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
import { parseArgs } from "node:util";
import { resolveFrameworkRoot, resolveWorkspace, runCli, UsageError } from "../shared/cli";
import type { Command } from "./commands/command";
import { installDependencies } from "./commands/install";
import { setupPackageManager } from "./commands/package-manager";
import { setupRuntime } from "./commands/runtime";
import { runBuild, runTests } from "./commands/suite";
import type { ResolvedConfig } from "./plan";

/** Para añadir un comando basta con registrarlo aquí. */
const COMMANDS: ReadonlyMap<string, Command> = new Map([
  ["runtime", setupRuntime],
  ["package-manager", setupPackageManager],
  ["install", installDependencies],
  ["test", runTests],
  ["build", runBuild],
]);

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
  const command = findCommand(positionals);
  const context = {
    config: readResolvedConfig(),
    frameworkRoot: resolveFrameworkRoot(values["framework-root"]),
    workspace: resolveWorkspace(values.workspace),
    workingDirectory: values["working-directory"],
  };
  return command(context, { suite: values.suite });
}

function findCommand(positionals: readonly string[]): Command {
  const command = positionals.length === 1 ? COMMANDS.get(positionals[0]!) : undefined;
  if (!command) throw new UsageError(`Uso: adapters.cjs <${[...COMMANDS.keys()].join("|")}> [opciones]`);
  return command;
}

function readResolvedConfig(): ResolvedConfig {
  const json = process.env.DEVOPS_CONFIG;
  if (!json) {
    throw new UsageError("Falta la variable DEVOPS_CONFIG con la configuración resuelta (output `config` de validate-config).");
  }
  try {
    return JSON.parse(json);
  } catch {
    throw new UsageError("DEVOPS_CONFIG no es JSON válido: pasa el output `config` de validate-config sin modificar.");
  }
}

runCli("de adapters", main);
