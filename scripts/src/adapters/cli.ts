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
import { appendFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { Diagnostic } from "../resolver/types";
import { annotation, escapeData, humanReadable } from "../shared/annotations";
import {
  checkCoverage,
  planInstall,
  planPackageManager,
  planRuntime,
  planSuite,
  SUITES,
  type CommandPlan,
  type Context,
  type Planned,
  type ResolvedConfig,
  type Suite,
} from "./plan";

const COMMANDS = ["runtime", "package-manager", "install", "test", "build"] as const;

class UsageError extends Error {}

function setOutputs(values: Record<string, string>) {
  const file = process.env.GITHUB_OUTPUT;
  const lines = Object.entries(values).map(([k, v]) => `${k}=${v}\n`);
  if (file) appendFileSync(file, lines.join(""));
  else for (const line of lines) process.stdout.write(line);
}

function summary(markdown: string) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + "\n");
}

function report(errors: Diagnostic[]): number {
  for (const e of errors) {
    console.log(annotation(e));
    console.error(humanReadable(e));
  }
  return 1;
}

function unwrap<T>(planned: Planned<T>): T | undefined {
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
    {
      severity: "error",
      path: "",
      pointer: "",
      keyword: "command",
      title: `Falló ${what}`,
      message: `\`${plan.command}\` ${how}.`,
      hint: "Revisa la salida del paso; el mismo comando se puede reproducir en local.",
    },
  ]);
}

function capture(command: string, cwd: string): string {
  const res = spawnSync(command, { cwd, shell: true, encoding: "utf8" });
  if (res.status !== 0) throw new Error(`\`${command}\` falló: ${res.stderr || res.error?.message || res.status}`);
  return res.stdout.trim();
}

export function main(argv = process.argv.slice(2)): number {
  const { values, positionals } = parseArgs({
    args: argv,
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
    frameworkRoot: path.resolve(values["framework-root"] ?? path.join(__dirname, "..", "..")),
    workspace: path.resolve(values.workspace ?? process.env.GITHUB_WORKSPACE ?? process.cwd()),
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
      summary(`### ${result.pct >= result.threshold ? "✅" : "❌"} ${line}`);
      if (result.pct >= result.threshold) {
        console.error(`✔ ${line}`);
        return 0;
      }
      return report([
        {
          severity: "error",
          path: "ci.tests.coverage.threshold",
          pointer: "",
          keyword: "coverage",
          title: "Coverage por debajo del umbral",
          message: `${line}.`,
          hint: `Añade pruebas o ajusta \`ci.tests.coverage.threshold\` en .devops/config.yml. Reporte: ${result.report}.`,
        },
      ]);
    }
  }
  return 2;
}

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  try {
    process.exitCode = main();
  } catch (err) {
    const internal = !(err instanceof UsageError);
    console.log(`::error title=${internal ? "Error interno de adapters" : "Uso incorrecto de adapters"}::${escapeData(err instanceof Error ? err.message : String(err))}`);
    if (internal) console.error(err);
    process.exitCode = 2;
  }
}
