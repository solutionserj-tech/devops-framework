/** Formato de diagnósticos para GitHub Actions y para la consola. */
import type { Diagnostic } from "../resolver/types";

// Escapado de los comandos de workflow de GitHub Actions.
export const escapeData = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
export const escapeProperty = (s: string) => escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

export function annotation(d: Diagnostic): string {
  const props = [
    d.file && `file=${escapeProperty(d.file)}`,
    d.line && `line=${d.line}`,
    d.col && `col=${d.col}`,
    `title=${escapeProperty(d.title ?? (d.severity === "error" ? "Configuración inválida" : "Aviso de configuración"))}`,
  ].filter(Boolean);
  const body = d.hint ? `${d.message}\n${d.hint}` : d.message;
  return `::${d.severity} ${props.join(",")}::${escapeData(body)}`;
}

export function humanReadable(d: Diagnostic): string {
  const where = d.file ? `${d.file}${d.line ? `:${d.line}${d.col ? `:${d.col}` : ""}` : ""}` : "(workflow)";
  return [`${d.severity === "error" ? "✖" : "⚠"} ${where}  ${d.message}`, d.hint && `    ${d.hint}`].filter(Boolean).join("\n");
}
