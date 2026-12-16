/** Plan de setup-runtime. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { succeed, type Result } from "../../shared/result";
import { display, unitDir, type Context } from "./context";
import { findRuntime } from "./find-adapter";
import { chooseVersion, validateVersion, type Version } from "./version";

export interface RuntimePlan extends Version {
  language: string;
  /** Paso de setup-runtime que instala el runtime. */
  setup: string;
}

/** Admite alias como lts/*. */
const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+*\/-]*$/;

export function planRuntime(ctx: Context): Result<RuntimePlan> {
  const adapter = findRuntime(ctx);
  if (!adapter.ok) return adapter;
  const { name, setup } = adapter.value;

  const chosen = chooseVersion({
    configured: ctx.config.runtime?.version,
    detect: () => readVersionFile(ctx, adapter.value["version-files"]),
    fallback: adapter.value["default-version"],
  });
  const version = validateVersion(chosen, {
    name,
    pattern: VERSION,
    hint: `Usa una versión como "22" o "22.11.0".`,
    configKey: "runtime.version",
  });
  if (!version.ok) return version;

  return succeed({ language: name, setup, ...version.value });
}

/** Primera línea del primer archivo de versión (p. ej. .nvmrc) que no esté vacío. */
function readVersionFile(ctx: Context, files: readonly string[]): Version | undefined {
  for (const file of files) {
    const fullPath = path.join(unitDir(ctx), file);
    if (!existsSync(fullPath)) continue;
    const version = readFileSync(fullPath, "utf8").split(/\r?\n/)[0]!.trim();
    if (version) return { version, versionSource: display(ctx, file) };
  }
  return undefined;
}
