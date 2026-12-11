/**
 * Motor de adapters (§08.1, SDF-25/26): traduce la configuración resuelta y los
 * manifiestos de adapters en versiones y comandos concretos. Sin efectos: lee
 * archivos, pero no ejecuta nada (eso lo hace cli.ts).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { Diagnostic } from "../resolver/types";
import {
  loadPackageManager,
  loadRuntime,
  MissingAdapterError,
  type PackageManagerAdapter,
  type RuntimeAdapter,
  type Task,
} from "./manifest";

/** La parte de la configuración resuelta (output `config` de validate-config) que usa el motor. */
export interface ResolvedConfig {
  runtime?: { language?: string; version?: string };
  packageManager?: { name?: string; version?: string };
  ci?: { tests?: { coverage?: { threshold?: number } } };
}

export type Planned<T> = { ok: true; value: T } | { ok: false; errors: Diagnostic[] };

export interface Context {
  frameworkRoot: string;
  /** Raíz del repositorio consumidor. */
  workspace: string;
  /** Unidad a procesar, relativa al workspace (la `path` de la matrix). */
  workingDirectory: string;
  config: ResolvedConfig;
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

// Las versiones del gestor de paquetes se sustituyen en un comando de shell:
// solo se aceptan caracteres de versión. Las de runtime admiten alias como lts/*.
const PM_VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]*$/;
const RUNTIME_VERSION = /^[0-9A-Za-z][0-9A-Za-z.+*\/-]*$/;

function error(message: string, hint?: string, path = ""): Diagnostic {
  return { severity: "error", path, pointer: "", keyword: "adapter", message, hint, title: "Error de adapter" };
}

const fail = <T>(...errors: Diagnostic[]): Planned<T> => ({ ok: false, errors });

function unitDir(ctx: Context): string {
  return path.resolve(ctx.workspace, ctx.workingDirectory);
}

/** Ruta legible de un archivo de la unidad, relativa al workspace. */
function display(ctx: Context, file: string): string {
  return path.posix.join(ctx.workingDirectory.split(path.sep).join("/"), file).replace(/^\.\//, "");
}

function missingAdapter(err: MissingAdapterError, configKey: string): Diagnostic {
  return error(
    `${err.category[0]!.toUpperCase()}${err.category.slice(1)} \`${err.adapterName}\` todavía no tiene adapter en esta versión del framework.`,
    err.available.length
      ? `Adapters disponibles: ${err.available.join(", ")}. Cambia \`${configKey}\` en .devops/config.yml o en los inputs del workflow.`
      : undefined,
    configKey,
  );
}

function withRuntime(ctx: Context): Planned<RuntimeAdapter> {
  const language = ctx.config.runtime?.language;
  if (!language) {
    return fail(
      error(
        "La configuración no define `runtime.language`.",
        "Añade `runtime.language` a .devops/config.yml o informa el input `runtime` del workflow.",
        "runtime.language",
      ),
    );
  }
  try {
    return { ok: true, value: loadRuntime(ctx.frameworkRoot, language) };
  } catch (err) {
    if (err instanceof MissingAdapterError) return fail(missingAdapter(err, "runtime.language"));
    throw err;
  }
}

function withPackageManager(ctx: Context): Planned<PackageManagerAdapter> {
  const name = ctx.config.packageManager?.name;
  if (!name) {
    return fail(
      error(
        "La configuración no define `packageManager.name`.",
        "Añade `packageManager.name` a .devops/config.yml o informa el input `package-manager` del workflow.",
        "packageManager.name",
      ),
    );
  }
  let adapter: PackageManagerAdapter;
  try {
    adapter = loadPackageManager(ctx.frameworkRoot, name);
  } catch (err) {
    if (err instanceof MissingAdapterError) return fail(missingAdapter(err, "packageManager.name"));
    throw err;
  }
  const language = ctx.config.runtime?.language;
  if (language && language !== adapter.runtime) {
    return fail(
      error(
        `\`${name}\` es un gestor de paquetes de ${adapter.runtime} y el runtime es \`${language}\`.`,
        "Elige un gestor de paquetes compatible con el runtime.",
        "packageManager.name",
      ),
    );
  }
  return { ok: true, value: adapter };
}

// ── setup-runtime ──────────────────────────────────────────────────────────

export interface RuntimePlan {
  language: string;
  version: string;
  /** De dónde salió la versión: "config", un archivo de versión o "default". */
  versionSource: string;
  /** Paso de setup-runtime que instala el runtime. */
  setup: string;
}

export function planRuntime(ctx: Context): Planned<RuntimePlan> {
  const adapter = withRuntime(ctx);
  if (!adapter.ok) return adapter;
  const { name, setup } = adapter.value;

  let version = ctx.config.runtime?.version;
  let versionSource = "config";
  if (!version) {
    for (const file of adapter.value["version-files"]) {
      const full = path.join(unitDir(ctx), file);
      if (!existsSync(full)) continue;
      const content = readFileSync(full, "utf8").split(/\r?\n/)[0]!.trim();
      if (content) {
        version = content;
        versionSource = display(ctx, file);
        break;
      }
    }
  }
  if (!version) {
    version = adapter.value["default-version"];
    versionSource = "default";
  }
  if (!RUNTIME_VERSION.test(version)) {
    return fail(
      error(
        `Versión de ${name} no válida: "${version}" (${versionSource}).`,
        `Usa una versión como "22" o "22.11.0".`,
        "runtime.version",
      ),
    );
  }
  return { ok: true, value: { language: name, version, versionSource, setup } };
}

// ── setup-package-manager ──────────────────────────────────────────────────

export interface PackageManagerPlan {
  name: string;
  version: string;
  versionSource: string;
  setupCommand: string;
  /** Solo si el adapter declara caché y existen sus archivos clave. */
  cache?: { pathCommand: string; key: string; restoreKey: string };
}

function readJson(file: string): Record<string, unknown> | undefined {
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    return typeof data === "object" && data !== null ? data : undefined;
  } catch {
    return undefined;
  }
}

export function planPackageManager(ctx: Context, runnerOs = "Linux"): Planned<PackageManagerPlan> {
  const adapter = withPackageManager(ctx);
  if (!adapter.ok) return adapter;
  const pm = adapter.value;
  const dir = unitDir(ctx);

  let version = ctx.config.packageManager?.version;
  let versionSource = "config";
  if (!version) {
    // Corepack: "packageManager": "pnpm@10.12.1+sha512.…"
    const field = readJson(path.join(dir, pm["manifest-file"]))?.packageManager;
    const match = typeof field === "string" ? /^([^@]+)@([^+]+)/.exec(field) : null;
    if (match && match[1] === pm.name) {
      version = match[2]!;
      versionSource = `${display(ctx, pm["manifest-file"])} (packageManager)`;
    }
  }
  if (!version) {
    version = pm["default-version"];
    versionSource = "default";
  }
  if (!PM_VERSION.test(version)) {
    return fail(
      error(
        `Versión de ${pm.name} no válida: "${version}" (${versionSource}).`,
        `Usa una versión como "10" o "10.12.1".`,
        "packageManager.version",
      ),
    );
  }

  let cache: PackageManagerPlan["cache"];
  const keyFiles = pm.cache?.["key-files"].map((f) => path.join(dir, f)) ?? [];
  if (pm.cache && keyFiles.length && keyFiles.every((f) => existsSync(f))) {
    const hash = createHash("sha256");
    for (const f of keyFiles) hash.update(readFileSync(f));
    const prefix = `devops-${runnerOs}-${pm.name}-${version}-`;
    cache = { pathCommand: pm.cache["path-command"], key: prefix + hash.digest("hex").slice(0, 32), restoreKey: prefix };
  }

  return {
    ok: true,
    value: { name: pm.name, version, versionSource, setupCommand: pm.setup.replaceAll("{version}", version), cache },
  };
}

// ── install-dependencies, execute-tests, execute-build ─────────────────────

export interface CommandPlan {
  command: string;
  /** Directorio absoluto donde se ejecuta. */
  cwd: string;
}

function checkUnit(ctx: Context, pm: PackageManagerAdapter): Diagnostic | undefined {
  const dir = unitDir(ctx);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return error(`No existe el directorio \`${ctx.workingDirectory}\` en el repositorio.`);
  }
  if (!existsSync(path.join(dir, pm["manifest-file"]))) {
    return error(
      `No se encontró \`${display(ctx, pm["manifest-file"])}\`, que necesita ${pm.name}.`,
      "Comprueba `packageManager.name` y la estructura del proyecto en .devops/config.yml.",
    );
  }
  return undefined;
}

export function planInstall(ctx: Context): Planned<CommandPlan> {
  const adapter = withPackageManager(ctx);
  if (!adapter.ok) return adapter;
  const pm = adapter.value;
  const problem = checkUnit(ctx, pm);
  if (problem) return fail(problem);
  if (!existsSync(path.join(unitDir(ctx), pm.lockfile))) {
    return fail(
      error(
        `Falta \`${display(ctx, pm.lockfile)}\`: el CI instala exactamente lo que fija el lockfile.`,
        `Ejecuta \`${pm.name} install\` en local y sube \`${pm.lockfile}\` al repositorio.`,
      ),
    );
  }
  return { ok: true, value: { command: pm.install, cwd: unitDir(ctx) } };
}

export function planSuite(ctx: Context, suite: Suite): Planned<CommandPlan> {
  const adapter = withPackageManager(ctx);
  if (!adapter.ok) return adapter;
  const pm = adapter.value;
  const problem = checkUnit(ctx, pm);
  if (problem) return fail(problem);

  const { task, configKey } = SUITES[suite];
  const script = pm.scripts[task];
  const manifestPath = display(ctx, pm["manifest-file"]);
  const scripts = readJson(path.join(unitDir(ctx), pm["manifest-file"]))?.scripts;
  if (typeof scripts !== "object" || scripts === null || typeof (scripts as Record<string, unknown>)[script] !== "string") {
    return fail(
      error(
        `\`${manifestPath}\` no define el script \`${script}\`, que el framework ejecuta para \`${configKey}\`.`,
        `Añade el script \`${script}\` a ${manifestPath} o desactiva \`${configKey}\` en .devops/config.yml.`,
        configKey,
      ),
    );
  }
  return { ok: true, value: { command: pm["run-script"].replaceAll("{script}", script), cwd: unitDir(ctx) } };
}

// ── coverage ───────────────────────────────────────────────────────────────

export interface CoverageResult {
  metric: string;
  pct: number;
  threshold: number;
  report: string;
}

export function checkCoverage(ctx: Context): Planned<CoverageResult> {
  const adapter = withRuntime(ctx);
  if (!adapter.ok) return adapter;
  const spec = adapter.value.coverage;
  if (!spec) {
    return fail(error(`El adapter de ${adapter.value.name} no sabe leer reportes de coverage.`));
  }
  const threshold = ctx.config.ci?.tests?.coverage?.threshold;
  if (typeof threshold !== "number") {
    return fail(
      error("La configuración no define `ci.tests.coverage.threshold`.", undefined, "ci.tests.coverage.threshold"),
    );
  }
  const report = display(ctx, spec.report);
  const data = readJson(path.join(unitDir(ctx), spec.report));
  if (!data) {
    return fail(error(`No se encontró el reporte de coverage \`${report}\` (o no es JSON válido).`, spec.hint));
  }
  const pct = (data.total as Record<string, { pct?: unknown }> | undefined)?.[spec.metric]?.pct;
  if (typeof pct !== "number") {
    return fail(error(`\`${report}\` no tiene \`total.${spec.metric}.pct\`.`, spec.hint));
  }
  return { ok: true, value: { metric: spec.metric, pct, threshold, report } };
}
