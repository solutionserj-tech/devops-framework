/**
 * CLI del motor de adapters, usada por las Composite Actions de la Fase 1.
 *
 *   node scripts/dist/adapters.cjs <comando> [--working-directory <dir>] [--suite <suite>]
 *
 *   runtime          → outputs language, version, version-source, setup
 *   package-manager  → instala el gestor; outputs name, version, cache, cache-path, cache-key, cache-restore-key
 *   install          → instala dependencias con el lockfile
 *   test --suite S   → lint | unit | integration | e2e | coverage (este último aplica el umbral)
 *   build            → ejecuta el build
 *
 * La configuración resuelta llega en la variable DEVOPS_CONFIG (output `config` de validate-config).
 * Códigos de salida: 0 ok · 1 error del proyecto o comando fallido · 2 error interno.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { parseArgs } from "node:util";
import { escapeData } from "../shared/annotations";
import { EXIT, resolveFrameworkRoot, resolveWorkspace, runCli, UsageError } from "../shared/cli";
import { errorDiagnostic, type Diagnostic } from "../shared/diagnostics";
import { appendSummary, formatOutputs, printDiagnostic, writeOutputs } from "../shared/github";
import type { Result } from "../shared/result";
import {
  checkCoverage,
  planInstall,
  planPackageManager,
  planRuntime,
  planSuite,
  SUITES,
  type CommandPlan,
  type Context,
  type ResolvedConfig,
  type Suite,
} from "./plan";

const COMMANDS = ["runtime", "package-manager", "install", "test", "build"] as const;

function setOutputs(values: Record<string, string>) {
  if (!writeOutputs(values)) process.stdout.write(formatOutputs(values));
}

function report(errors: Diagnostic[]): number {
  for (const e of errors) printDiagnostic(e);
  return EXIT.failed;
}

function unwrap<T>(planned: Result<T>): T | undefined {
  if (planned.ok) return planned.value;
  report(planned.errors);
  return undefined;
}

/** Ejecuta un comando del adapter (texto del manifiesto del framework, no del consumidor). */
function execute(plan: CommandPlan, what: string): number {
  console.log(`::group::${escapeData(`${what}: ${plan.command}`)}`);
  const res = spawnSync(plan.command, { cwd: plan.cwd, shell: true, stdio: "inherit" });
  console.log("::endgroup::");
  if (res.status === 0) return 0;
  const how = res.error ? `no se pudo ejecutar (${res.error.message})` : `terminó con código ${res.status ?? res.signal}`;
  return report([
    errorDiagnostic({
      keyword: "command",
      title: `Falló ${what}`,
      message: `\`${plan.command}\` ${how}.`,
      hint: "Revisa la salida del paso; el mismo comando se puede reproducir en local.",
    }),
  ]);
}

function capture(command: string, cwd: string): string {
  const res = spawnSync(command, { cwd, shell: true, encoding: "utf8" });
  if (res.status !== 0) throw new Error(`\`${command}\` falló: ${res.stderr || res.error?.message || res.status}`);
  return res.stdout.trim();
}

function main(): number {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "working-directory": { type: "string", default: "." },
      suite: { type: "string" },
      workspace: { type: "string" },
      "framework-root": { type: "string" },
    },
  });
  const command = positionals[0];
  if (positionals.length !== 1 || !COMMANDS.includes(command as (typeof COMMANDS)[number])) {
    throw new UsageError(`Uso: adapters.cjs <${COMMANDS.join("|")}> [opciones]`);
  }
  const rawConfig = process.env.DEVOPS_CONFIG;
  if (!rawConfig) throw new UsageError("Falta la variable DEVOPS_CONFIG con la configuración resuelta (output `config` de validate-config).");
  let config: ResolvedConfig;
  try {
    config = JSON.parse(rawConfig);
  } catch {
    throw new UsageError("DEVOPS_CONFIG no es JSON válido: pasa el output `config` de validate-config sin modificar.");
  }

  const ctx: Context = {
    frameworkRoot: resolveFrameworkRoot(values["framework-root"]),
    workspace: resolveWorkspace(values.workspace),
    workingDirectory: values["working-directory"]!,
    config,
  };

  switch (command) {
    case "runtime": {
      const plan = unwrap(planRuntime(ctx));
      if (!plan) return 1;
      console.error(`${plan.language} ${plan.version} (versión tomada de: ${plan.versionSource})`);
      setOutputs({ language: plan.language, version: plan.version, "version-source": plan.versionSource, setup: plan.setup });
      return 0;
    }

    case "package-manager": {
      const plan = unwrap(planPackageManager(ctx, process.env.RUNNER_OS ?? "Linux"));
      if (!plan) return 1;
      console.error(`${plan.name} ${plan.version} (versión tomada de: ${plan.versionSource})`);
      const cwd = path.resolve(ctx.workspace, ctx.workingDirectory);
      const status = execute({ command: plan.setupCommand, cwd }, `instalar ${plan.name}`);
      if (status !== 0) return status;
      const outputs: Record<string, string> = { name: plan.name, version: plan.version, cache: "false" };
      if (plan.cache) {
        Object.assign(outputs, {
          cache: "true",
          "cache-path": capture(plan.cache.pathCommand, cwd),
          "cache-key": plan.cache.key,
          "cache-restore-key": plan.cache.restoreKey,
        });
      } else {
        console.error("Sin caché: no hay lockfile todavía.");
      }
      setOutputs(outputs);
      return 0;
    }

    case "install": {
      const plan = unwrap(planInstall(ctx));
      return plan ? execute(plan, "install") : 1;
    }

    case "test":
    case "build": {
      const suite = (command === "build" ? "build" : values.suite) as Suite | undefined;
      if (!suite || !(suite in SUITES) || (command === "test" && suite === "build")) {
        throw new UsageError(`--suite debe ser uno de: ${Object.keys(SUITES).filter((s) => s !== "build").join(", ")}.`);
      }
      const plan = unwrap(planSuite(ctx, suite));
      if (!plan) return 1;
      const status = execute(plan, SUITES[suite].task);
      if (status !== 0 || suite !== "coverage") return status;

      const result = unwrap(checkCoverage(ctx));
      if (!result) return 1;
      const line = `Coverage (${result.metric}): ${result.pct} % · umbral ${result.threshold} %`;
      appendSummary(`### ${result.pct >= result.threshold ? "✅" : "❌"} ${line}\n`);
      if (result.pct >= result.threshold) {
        console.error(`✔ ${line}`);
        return 0;
      }
      return report([
        errorDiagnostic({
          path: "ci.tests.coverage.threshold",
          keyword: "coverage",
          title: "Coverage por debajo del umbral",
          message: `${line}.`,
          hint: `Añade pruebas o ajusta \`ci.tests.coverage.threshold\` en .devops/config.yml. Reporte: ${result.report}.`,
        }),
      ]);
    }
  }
  return 2;
}

runCli("de adapters", main);
