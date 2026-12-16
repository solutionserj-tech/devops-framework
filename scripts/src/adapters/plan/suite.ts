/** Planes de install-dependencies, execute-tests y execute-build. */
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { Diagnostic } from "../../shared/diagnostics";
import { fail, succeed, type Result } from "../../shared/result";
import type { PackageManagerAdapter, Task } from "../manifest";
import { adapterError, display, readJson, unitDir, type Context } from "./context";
import { findPackageManager } from "./find-adapter";

export interface CommandPlan {
  command: string;
  /** Directorio absoluto donde se ejecuta. */
  cwd: string;
}

export const SUITES = {
  lint: { task: "lint", configKey: "ci.lint" },
  unit: { task: "test:unit", configKey: "ci.tests.unit" },
  integration: { task: "test:integration", configKey: "ci.tests.integration" },
  e2e: { task: "test:e2e", configKey: "ci.tests.e2e" },
  coverage: { task: "coverage", configKey: "ci.tests.coverage" },
  build: { task: "build", configKey: "ci.build" },
} as const satisfies Record<string, { task: Task; configKey: string }>;
export type Suite = keyof typeof SUITES;

export function planInstall(ctx: Context): Result<CommandPlan> {
  const adapter = findPackageManagerForUnit(ctx);
  if (!adapter.ok) return adapter;
  const pm = adapter.value;
  const cwd = unitDir(ctx);

  if (!existsSync(path.join(cwd, pm.lockfile))) {
    return fail(
      adapterError(
        `Falta \`${display(ctx, pm.lockfile)}\`: el CI instala exactamente lo que fija el lockfile.`,
        `Ejecuta \`${pm.name} install\` en local y sube \`${pm.lockfile}\` al repositorio.`,
      ),
    );
  }
  return succeed({ command: pm.install, cwd });
}

export function planSuite(ctx: Context, suite: Suite): Result<CommandPlan> {
  const adapter = findPackageManagerForUnit(ctx);
  if (!adapter.ok) return adapter;
  const pm = adapter.value;
  const cwd = unitDir(ctx);

  const { task, configKey } = SUITES[suite];
  const script = pm.scripts[task];
  if (!definesScript(path.join(cwd, pm["manifest-file"]), script)) {
    const manifest = display(ctx, pm["manifest-file"]);
    return fail(
      adapterError(
        `\`${manifest}\` no define el script \`${script}\`, que el framework ejecuta para \`${configKey}\`.`,
        `Añade el script \`${script}\` a ${manifest} o desactiva \`${configKey}\` en .devops/config.yml.`,
        configKey,
      ),
    );
  }
  return succeed({ command: pm["run-script"].replaceAll("{script}", script), cwd });
}

function definesScript(manifestFile: string, script: string): boolean {
  const scripts = readJson(manifestFile)?.scripts;
  if (typeof scripts !== "object" || scripts === null) return false;
  return typeof (scripts as Record<string, unknown>)[script] === "string";
}

/** El gestor de paquetes, si la unidad existe y tiene el manifiesto que ese gestor necesita. */
function findPackageManagerForUnit(ctx: Context): Result<PackageManagerAdapter> {
  const adapter = findPackageManager(ctx);
  if (!adapter.ok) return adapter;
  const problem = findUnitProblem(ctx, adapter.value);
  return problem ? fail(problem) : adapter;
}

function findUnitProblem(ctx: Context, pm: PackageManagerAdapter): Diagnostic | undefined {
  const dir = unitDir(ctx);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return adapterError(`No existe el directorio \`${ctx.workingDirectory}\` en el repositorio.`);
  }
  if (!existsSync(path.join(dir, pm["manifest-file"]))) {
    return adapterError(
      `No se encontró \`${display(ctx, pm["manifest-file"])}\`, que necesita ${pm.name}.`,
      "Comprueba `packageManager.name` y la estructura del proyecto en .devops/config.yml.",
    );
  }
  return undefined;
}
