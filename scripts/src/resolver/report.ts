/** Textos del resolver: job summary y errores en consola. */
import { annotation, humanReadable } from "../shared/annotations";
import { errorDiagnostic, type Diagnostic } from "../shared/diagnostics";
import { appendSummary, printDiagnostic } from "../shared/github";
import type { ResolvedProject } from "./resolve";

export function reportMissingConfig(configFile: string): void {
  const missing = errorDiagnostic({
    keyword: "file",
    message: `No se encontró el archivo de configuración ${configFile}.`,
    hint: "Crea .devops/config.yml en el repositorio o indica otra ruta con el input `config-file`.",
  });
  printDiagnostic(missing);
  appendSummary(diagnosticsTable("❌ Configuración no encontrada", [missing]));
}

export function reportInvalidConfig(configFile: string, errors: Diagnostic[]): void {
  for (const error of errors) console.log(annotation(error));
  console.error(`\nLa configuración no es válida (${errors.length} error${errors.length === 1 ? "" : "es"}):\n`);
  for (const error of errors) console.error(humanReadable(error));
  appendSummary(diagnosticsTable(`❌ ${configFile}: configuración inválida`, errors));
}

export function summarizeResolved(configFile: string, { config, warnings }: ResolvedProject, intent?: string): void {
  const lines = [
    `### ✅ ${configFile}: configuración resuelta`,
    "",
    `**Intención:** ${intent ? `\`${intent}\`` : "ninguna regla de `branching` coincide con esta ejecución"}`,
    "",
    "<details><summary>Configuración normalizada</summary>",
    "",
    "```json",
    JSON.stringify(config, null, 2),
    "```",
    "",
    "</details>",
    "",
    warnings.length ? diagnosticsTable("⚠️ Avisos", warnings) : "",
  ];
  appendSummary(lines.join("\n"));
}

function diagnosticsTable(title: string, diagnostics: Diagnostic[]): string {
  const header = ["| Ubicación | Clave | Problema | Cómo corregirlo |", "|---|---|---|---|"];
  return [`### ${title}`, "", ...header, ...diagnostics.map(tableRow), ""].join("\n");
}

function tableRow({ file, line, path, message, hint }: Diagnostic): string {
  const position = line ? `:${line}` : "";
  const place = file ? `${file}${position}` : "workflow";
  return `| ${cell(place)} | \`${cell(path) || "/"}\` | ${cell(message)} | ${cell(hint)} |`;
}

const cell = (text = ""): string => text.replace(/\|/g, "\\|").replace(/\n/g, " ");
