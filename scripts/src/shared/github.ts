/** Comunicación con el runner de GitHub Actions: anotaciones, outputs y job summary. */
import { appendFileSync } from "node:fs";
import { annotation, humanReadable } from "./annotations";
import type { Diagnostic } from "./diagnostics";

/** Emite el diagnóstico como anotación (stdout) y en formato legible (stderr). */
export function printDiagnostic(diagnostic: Diagnostic): void {
  console.log(annotation(diagnostic));
  console.error(humanReadable(diagnostic));
}

/** Escribe los outputs del paso. Devuelve `false` fuera de GitHub Actions, donde no hay dónde escribirlos. */
export function writeOutputs(values: Readonly<Record<string, string>>): boolean {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return false;
  for (const [name, value] of Object.entries(values)) appendFileSync(file, `${name}=${value}\n`);
  return true;
}

/** Añade Markdown al job summary; no hace nada fuera de GitHub Actions. */
export function appendSummary(markdown: string): void {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, markdown);
}
