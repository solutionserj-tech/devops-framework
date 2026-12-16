/** Comunicación con el runner de GitHub Actions: anotaciones, outputs y job summary. */
import { appendFileSync } from "node:fs";
import { annotation, humanReadable } from "./annotations";
import { EXIT } from "./cli";
import type { Diagnostic } from "./diagnostics";

/** Emite el diagnóstico como anotación (stdout) y en formato legible (stderr). */
export function printDiagnostic(diagnostic: Diagnostic): void {
  console.log(annotation(diagnostic));
  console.error(humanReadable(diagnostic));
}

/** Emite los errores y devuelve el código de salida correspondiente. */
export function reportErrors(errors: readonly Diagnostic[]): number {
  errors.forEach(printDiagnostic);
  return EXIT.failed;
}

/** Los outputs en el formato `nombre=valor` de GITHUB_OUTPUT. */
export function formatOutputs(values: Readonly<Record<string, string>>): string {
  return Object.entries(values)
    .map(([name, value]) => `${name}=${value}\n`)
    .join("");
}

/** Escribe los outputs del paso. Devuelve `false` fuera de GitHub Actions, donde no hay dónde escribirlos. */
export function writeOutputs(values: Readonly<Record<string, string>>): boolean {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return false;
  appendFileSync(file, formatOutputs(values));
  return true;
}

/** Añade Markdown al job summary; no hace nada fuera de GitHub Actions. */
export function appendSummary(markdown: string): void {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, markdown);
}
