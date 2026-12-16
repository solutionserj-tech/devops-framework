/** Arranque común de los puntos de entrada de scripts/dist. */
import path from "node:path";
import { escapeData } from "./annotations";

/** Códigos de salida de los motores. */
export const EXIT = { ok: 0, failed: 1, internal: 2 } as const;

/** La CLI se invocó mal: se informa sin traza porque no es un fallo del motor. */
export class UsageError extends Error {}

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
export function runCli(engine: string, main: () => number): void {
  try {
    process.exitCode = main();
  } catch (err) {
    const misused = err instanceof UsageError;
    const title = `${misused ? "Uso incorrecto" : "Error interno"} ${engine}`;
    console.log(`::error title=${title}::${escapeData(err instanceof Error ? err.message : String(err))}`);
    if (!misused) console.error(err);
    process.exitCode = EXIT.internal;
  }
}
