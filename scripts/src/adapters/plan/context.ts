/** Datos y utilidades que comparten todos los planes. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { errorDiagnostic, type Diagnostic } from "../../shared/diagnostics";

/** La parte de la configuración resuelta (output `config` de validate-config) que usa el motor. */
export interface ResolvedConfig {
  runtime?: { language?: string; version?: string };
  packageManager?: { name?: string; version?: string };
  ci?: { tests?: { coverage?: { threshold?: number } } };
}

export interface Context {
  frameworkRoot: string;
  /** Raíz del repositorio consumidor. */
  workspace: string;
  /** Unidad a procesar, relativa al workspace (la `path` de la matrix). */
  workingDirectory: string;
  config: ResolvedConfig;
}

/** Directorio absoluto de la unidad. */
export function unitDir(ctx: Context): string {
  return path.resolve(ctx.workspace, ctx.workingDirectory);
}

/** Ruta legible de un archivo de la unidad, relativa al workspace. */
export function display(ctx: Context, file: string): string {
  return path.posix.join(ctx.workingDirectory.split(path.sep).join("/"), file).replace(/^\.\//, "");
}

/** Objeto JSON del archivo, o `undefined` si no existe o no es válido. */
export function readJson(file: string): Record<string, unknown> | undefined {
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    return typeof data === "object" && data !== null ? data : undefined;
  } catch {
    return undefined;
  }
}

export function adapterError(message: string, hint?: string, configKey = ""): Diagnostic {
  return errorDiagnostic({ keyword: "adapter", title: "Error de adapter", path: configKey, message, hint });
}
