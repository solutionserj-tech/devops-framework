/**
 * Resolver de .devops/config.yml (§05, SDF-23).
 *
 *   node scripts/dist/resolver.cjs \
 *     --config .devops/config.yml \
 *     [--workspace <repo consumidor>] [--framework-root <repo framework>] \
 *     [--input runtime=node --input package-manager=pnpm] \
 *     [--output-file resolved.json]
 *
 * Códigos de salida: 0 configuración válida · 1 configuración inválida · 2 error interno.
 * En GitHub Actions escribe los outputs `config` y `matrix`, anotaciones y el job summary.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { resolve } from "./resolve";
import type { Diagnostic } from "./types";

// Escapado de los comandos de workflow de GitHub Actions.
const escapeData = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escapeProperty = (s: string) => escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

export function annotation(d: Diagnostic): string {
  const props = [
    d.file && `file=${escapeProperty(d.file)}`,
    d.line && `line=${d.line}`,
    d.col && `col=${d.col}`,
    `title=${escapeProperty(d.severity === "error" ? "Configuración inválida" : "Aviso de configuración")}`,
  ].filter(Boolean);
  const body = d.hint ? `${d.message}\n${d.hint}` : d.message;
  return `::${d.severity} ${props.join(",")}::${escapeData(body)}`;
}

export function humanReadable(d: Diagnostic): string {
  const where = d.file ? `${d.file}${d.line ? `:${d.line}${d.col ? `:${d.col}` : ""}` : ""}` : "(workflow)";
  return [`${d.severity === "error" ? "✖" : "⚠"} ${where}  ${d.message}`, d.hint && `    ${d.hint}`].filter(Boolean).join("\n");
}

function summaryTable(title: string, diagnostics: Diagnostic[]): string {
  const cell = (s: string | undefined) => (s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
  const rows = diagnostics.map(
    (d) => `| ${cell(d.file ? `${d.file}${d.line ? `:${d.line}` : ""}` : "workflow")} | \`${cell(d.path) || "/"}\` | ${cell(d.message)} | ${cell(d.hint)} |`,
  );
  return [`### ${title}`, "", "| Ubicación | Clave | Problema | Cómo corregirlo |", "|---|---|---|---|", ...rows, ""].join("\n");
}

function main(): number {
  const { values } = parseArgs({
    options: {
      config: { type: "string", default: ".devops/config.yml" },
      workspace: { type: "string" },
      "framework-root": { type: "string" },
      input: { type: "string", multiple: true, default: [] },
      "output-file": { type: "string" },
    },
    strict: true,
  });

  const workspace = path.resolve(values.workspace ?? process.env.GITHUB_WORKSPACE ?? process.cwd());
  // El bundle vive en scripts/dist/: la raíz del framework está dos niveles arriba (ADR 0003).
  const frameworkRoot = path.resolve(values["framework-root"] ?? path.join(__dirname, "..", ".."));
  const configPath = path.resolve(workspace, values.config!);
  const configFile = path.relative(workspace, configPath).split(path.sep).join("/");

  const inputs: Record<string, string> = {};
  for (const pair of values.input ?? []) {
    const eq = pair.indexOf("=");
    if (eq <= 0) throw new Error(`--input debe tener la forma nombre=valor; se recibió "${pair}".`);
    inputs[pair.slice(0, eq)] = pair.slice(eq + 1);
  }

  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  const outputFile = process.env.GITHUB_OUTPUT;

  if (!existsSync(configPath)) {
    const d: Diagnostic = {
      severity: "error",
      path: "",
      pointer: "",
      keyword: "file",
      message: `No se encontró el archivo de configuración ${configFile}.`,
      hint: "Crea .devops/config.yml en el repositorio o indica otra ruta con el input `config-file`.",
    };
    console.log(annotation(d));
    console.error(humanReadable(d));
    if (summaryFile) appendFileSync(summaryFile, summaryTable("❌ Configuración no encontrada", [d]));
    return 1;
  }

  const result = resolve({ frameworkRoot, configText: readFileSync(configPath, "utf8"), configFile, inputs });

  for (const w of result.warnings) {
    console.log(annotation(w));
    console.error(humanReadable(w));
  }

  if (!result.ok) {
    for (const e of result.errors) console.log(annotation(e));
    console.error(`\nLa configuración no es válida (${result.errors.length} error${result.errors.length === 1 ? "" : "es"}):\n`);
    for (const e of result.errors) console.error(humanReadable(e));
    if (summaryFile) {
      appendFileSync(summaryFile, summaryTable(`❌ ${configFile}: configuración inválida`, result.errors));
    }
    return 1;
  }

  const payload = { config: result.config, matrix: result.matrix, sources: result.sources };
  if (outputFile) {
    appendFileSync(outputFile, `config=${JSON.stringify(result.config)}\nmatrix=${JSON.stringify(result.matrix)}\n`);
  }
  if (values["output-file"]) writeFileSync(values["output-file"], JSON.stringify(payload, null, 2) + "\n");
  if (summaryFile) {
    const body = [
      `### ✅ ${configFile}: configuración resuelta`,
      "",
      "<details><summary>Configuración normalizada</summary>",
      "",
      "```json",
      JSON.stringify(result.config, null, 2),
      "```",
      "",
      "</details>",
      "",
      result.warnings.length ? summaryTable("⚠️ Avisos", result.warnings) : "",
    ].join("\n");
    appendFileSync(summaryFile, body);
  }
  if (!outputFile && !values["output-file"]) console.log(JSON.stringify(payload, null, 2));
  else console.error(`✔ ${configFile}: configuración válida.`);
  return 0;
}

// Solo se ejecuta como bundle CommonJS; al importarse desde las pruebas (ESM) no hace nada.
if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.log(`::error title=Error interno del resolver::${escapeData(err instanceof Error ? err.message : String(err))}`);
    console.error(err);
    process.exitCode = 2;
  }
}
