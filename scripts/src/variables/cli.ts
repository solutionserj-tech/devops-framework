/**
 * Motor de variables-scan.yml y environment-validation.yml (§3.4, §6.4, ADR 0016).
 *
 *   CONFIG=<configuración resuelta> node scripts/dist/variables.cjs plan  [--environment <entorno>]
 *   CONFIG=… VARS=<nombres> VARS_PRESENT=<presencia> [SECRETS=<nombres> SECRETS_PRESENT=<presencia>] \
 *     node scripts/dist/variables.cjs check [--environment <entorno>]
 *
 * plan escribe los outputs `vars` y `secrets`: los nombres cuya presencia comprueba el workflow
 * con `vars[nombre] != ''` y `secrets[nombre] != ''`. Al runner solo llegan true o false (ADR 0016).
 * check compara lo que el repositorio declara y referencia con esa presencia.
 * Códigos de salida: 0 correcto · 1 falta algo o no se cumple la convención · 2 error interno.
 */
import path from "node:path";
import { parseArgs } from "node:util";
import { EXIT, resolveWorkspace, runCli } from "../shared/cli";
import { appendSummary, printDiagnostic, writeOutputs } from "../shared/github";
import { check, MAX_NAMES, namesToCheck, undeclaredEnvironment, type Declared, type Finding, type Report } from "./check";
import { findReferences, type Kind } from "./references";

const TITLE = "Variables";

function main(): number {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      environment: { type: "string" },
      workspace: { type: "string" },
      "config-file": { type: "string", default: ".devops/config.yml" },
    },
  });
  const command = positionals[0];
  const workspace = resolveWorkspace(values.workspace);
  const config = JSON.parse(process.env.CONFIG || "{}") as { variables?: Declared };
  const base = {
    declared: config.variables ?? {},
    references: findReferences(workspace),
    environment: values.environment || undefined,
    configFile: values["config-file"].split(path.sep).join("/"),
  };

  if (command === "plan") {
    const error = undeclaredEnvironment(base);
    if (error) return fail([error]);
    const outputs: Record<string, string> = {};
    for (const kind of ["vars", "secrets"] as const) {
      const names = namesToCheck(base, kind);
      if (names.length > MAX_NAMES) {
        print({ severity: "warning", message: `Solo se comprueban los primeros ${MAX_NAMES} de ${names.length} ${kind}.` });
      }
      outputs[kind] = JSON.stringify(names.slice(0, MAX_NAMES));
    }
    writeOutputs(outputs);
    return EXIT.ok;
  }
  if (command !== "check") throw new Error(`Orden desconocida: ${command ?? "(ninguna)"}. Usa plan o check.`);

  const report = check({ ...base, vars: presence("vars") ?? new Map(), secrets: presence("secrets") });
  report.findings.forEach(print);
  appendSummary(summary(report, base.environment));
  const missing = report.rows.filter((row) => row.status === "missing").length;
  writeOutputs({ missing: String(missing) });
  return report.findings.some((f) => f.severity === "error") ? EXIT.failed : EXIT.ok;
}

/** Presencia por nombre, alineada con los nombres de `plan`. Sin <TIPO>_PRESENT, no se comprobó. */
function presence(kind: Kind): Map<string, boolean> | undefined {
  const prefix = kind.toUpperCase();
  const raw = process.env[`${prefix}_PRESENT`];
  if (!raw) return undefined;
  const names = JSON.parse(process.env[prefix] || "[]") as string[];
  const present = JSON.parse(raw) as string[];
  if (present.length !== names.length) throw new Error(`${prefix}_PRESENT no corresponde a los nombres de plan.`);
  return new Map(names.map((name, i) => [name, present[i] === "true"]));
}

function fail(findings: Finding[]): number {
  findings.forEach(print);
  return EXIT.failed;
}

function print(finding: Finding): void {
  printDiagnostic({ path: "", pointer: "", keyword: "variables", title: TITLE, ...finding });
}

const STATUS = { present: "✅ existe", missing: "❌ no existe", unchecked: "— sin comprobar" } as const;

function summary({ rows, findings }: Report, environment?: string): string {
  const errors = findings.filter((f) => f.severity === "error").length;
  const scope = environment === undefined ? "repositorio" : `entorno ${environment}`;
  const title = errors === 0 ? `✅ Variables del ${scope}: correctas` : `❌ Variables del ${scope}: ${errors} ${errors === 1 ? "error" : "errores"}`;
  if (rows.length === 0) return `### ${title}\n\nNo se declara ni se usa ninguna variable ni secreto.\n`;
  const table = rows.map(
    ({ kind, name, declared, references, status }) =>
      `| ${kind} | ${name} | ${declared ? "sí" : "no"} | ${references.length} | ${STATUS[status]} |`,
  );
  return [
    `### ${title}`,
    "",
    "| Tipo | Nombre | Declarada | Referencias | Estado |",
    "|---|---|---|---|---|",
    ...table,
    "",
    rows.some((row) => row.status === "unchecked") ? "Lo que está «sin comprobar» necesita `check-secrets` (ADR 0016).\n" : "",
  ].join("\n");
}

runCli("de variables", main);
