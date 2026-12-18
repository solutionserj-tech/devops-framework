/** Arranque común de los puntos de entrada de scripts/dist. */
import path from "node:path";
import { escapeData } from "./annotations";

/** Códigos de salida de los motores. */
export const EXIT = { ok: 0, failed: 1, internal: 2 } as const;

/** Raíz del framework: el bundle vive en scripts/dist/, dos niveles por debajo (ADR 0003). */
export function resolveFrameworkRoot(option: string | undefined): string {
  return path.resolve(option ?? path.join(__dirname, "..", ".."));
}

/** Raíz del repositorio consumidor. */
export function resolveWorkspace(option: string | undefined): string {
  return path.resolve(option ?? process.env.GITHUB_WORKSPACE ?? process.cwd());
}

/**
 * Ejecuta `main` y traduce su resultado a código de salida.
 * `engine` completa el título del error, p. ej. "del resolver".
 */
export function runCli(engine: string, main: () => number | Promise<number>): void {
  const fail = (err: unknown) => {
    console.log(`::error title=Error interno ${engine}::${escapeData(err instanceof Error ? err.message : String(err))}`);
    console.error(err);
    process.exitCode = EXIT.internal;
  };
  try {
    const code = main();
    if (typeof code === "number") process.exitCode = code;
    else code.then((value) => (process.exitCode = value), fail);
  } catch (err) {
    fail(err);
  }
}
