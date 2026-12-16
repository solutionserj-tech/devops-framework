/** Plan de setup-package-manager. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { succeed, type Result } from "../../shared/result";
import type { PackageManagerAdapter } from "../manifest";
import { display, readJson, unitDir, type Context } from "./context";
import { findPackageManager } from "./find-adapter";
import { chooseVersion, validateVersion, type Version } from "./version";

export interface CachePlan {
  pathCommand: string;
  key: string;
  restoreKey: string;
}

export interface PackageManagerPlan extends Version {
  name: string;
  setupCommand: string;
  /** Solo si el adapter declara caché y existen sus archivos clave. */
  cache?: CachePlan;
}

/** La versión se sustituye en un comando de shell: solo se aceptan caracteres de versión. */
const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]*$/;

export function planPackageManager(ctx: Context, runnerOs = "Linux"): Result<PackageManagerPlan> {
  const adapter = findPackageManager(ctx);
  if (!adapter.ok) return adapter;
  const pm = adapter.value;

  const chosen = chooseVersion({
    configured: ctx.config.packageManager?.version,
    detect: () => readCorepackVersion(ctx, pm),
    fallback: pm["default-version"],
  });
  const checked = validateVersion(chosen, {
    name: pm.name,
    pattern: VERSION,
    hint: `Usa una versión como "10" o "10.12.1".`,
    configKey: "packageManager.version",
  });
  if (!checked.ok) return checked;

  const { version } = checked.value;
  return succeed({
    name: pm.name,
    ...checked.value,
    setupCommand: pm.setup.replaceAll("{version}", version),
    cache: planCache(pm, unitDir(ctx), `devops-${runnerOs}-${pm.name}-${version}-`),
  });
}

/** Campo de Corepack: "packageManager": "pnpm@10.12.1+sha512.…" */
function readCorepackVersion(ctx: Context, pm: PackageManagerAdapter): Version | undefined {
  const manifest = pm["manifest-file"];
  const field = readJson(path.join(unitDir(ctx), manifest))?.packageManager;
  if (typeof field !== "string") return undefined;

  const [, name, version] = /^([^@]+)@([^+]+)/.exec(field) ?? [];
  if (name !== pm.name || !version) return undefined;
  return { version, versionSource: `${display(ctx, manifest)} (packageManager)` };
}

/** La clave cambia con el contenido de los archivos clave; `prefix` permite reutilizar una caché anterior. */
function planCache({ cache }: PackageManagerAdapter, dir: string, prefix: string): CachePlan | undefined {
  if (!cache) return undefined;
  const keyFiles = cache["key-files"].map((file) => path.join(dir, file));
  if (!keyFiles.length || !keyFiles.every((file) => existsSync(file))) return undefined;

  const hash = createHash("sha256");
  for (const file of keyFiles) hash.update(readFileSync(file));
  return { pathCommand: cache["path-command"], key: prefix + hash.digest("hex").slice(0, 32), restoreKey: prefix };
}
