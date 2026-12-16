/**
 * Resolver de .devops/config.yml (§05, SDF-23).
 *
 *   node scripts/dist/resolver.cjs \
 *     --config .devops/config.yml \
 *     [--workspace <repo consumidor>] [--framework-root <repo framework>] \
 *     [--input runtime=node --input package-manager=pnpm] \
 *     [--working-directory <raíz del proyecto dentro del repositorio>] \
 *     [--output-file resolved.json]
 *
 * Códigos de salida: 0 configuración válida · 1 configuración inválida · 2 error interno.
 * En GitHub Actions escribe los outputs `config` y `matrix`, anotaciones y el job summary.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { resolve } from "./resolve";
import { annotation, humanReadable } from "../shared/annotations";
import { EXIT, resolveFrameworkRoot, resolveWorkspace, runCli } from "../shared/cli";
import { errorDiagnostic, type Diagnostic } from "../shared/diagnostics";
import { appendSummary, printDiagnostic, writeOutputs } from "../shared/github";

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
      "working-directory": { type: "string", default: "." },
    },
    strict: true,
  });

  const workspace = resolveWorkspace(values.workspace);
  const frameworkRoot = resolveFrameworkRoot(values["framework-root"]);
  const configPath = path.resolve(workspace, values.config!);
  const configFile = path.relative(workspace, configPath).split(path.sep).join("/");

  const inputs: Record<string, string> = {};
  for (const pair of values.input ?? []) {
    const eq = pair.indexOf("=");
    if (eq <= 0) throw new Error(`--input debe tener la forma nombre=valor; se recibió "${pair}".`);
    inputs[pair.slice(0, eq)] = pair.slice(eq + 1);
  }

  if (!existsSync(configPath)) {
    const missing = errorDiagnostic({
      keyword: "file",
      message: `No se encontró el archivo de configuración ${configFile}.`,
      hint: "Crea .devops/config.yml en el repositorio o indica otra ruta con el input `config-file`.",
    });
    printDiagnostic(missing);
    appendSummary(summaryTable("❌ Configuración no encontrada", [missing]));
    return EXIT.failed;
  }

  const result = resolve({ frameworkRoot, configText: readFileSync(configPath, "utf8"), configFile, inputs });

  for (const w of result.warnings) printDiagnostic(w);

  if (!result.ok) {
    for (const e of result.errors) console.log(annotation(e));
    console.error(`\nLa configuración no es válida (${result.errors.length} error${result.errors.length === 1 ? "" : "es"}):\n`);
    for (const e of result.errors) console.error(humanReadable(e));
    appendSummary(summaryTable(`❌ ${configFile}: configuración inválida`, result.errors));
    return EXIT.failed;
  }

  // Las rutas de la matrix son relativas a la raíz del proyecto; se devuelven
  // relativas a la raíz del repositorio para que los jobs las usen directamente.
  const base = path.posix.normalize(values["working-directory"]!.split(path.sep).join("/"));
  if (base.startsWith("../") || path.posix.isAbsolute(base)) {
    throw new Error(`--working-directory debe ser una ruta dentro del repositorio; se recibió "${values["working-directory"]}".`);
  }
  const matrix = result.matrix.map((u) => ({ ...u, path: path.posix.join(base, u.path) }));
  const payload = { config: result.config, matrix, sources: result.sources };
  const written = writeOutputs({ config: JSON.stringify(result.config), matrix: JSON.stringify(matrix) });
  if (values["output-file"]) writeFileSync(values["output-file"], JSON.stringify(payload, null, 2) + "\n");
  appendSummary(
    [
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
    ].join("\n"),
  );
  if (!written && !values["output-file"]) console.log(JSON.stringify(payload, null, 2));
  else console.error(`✔ ${configFile}: configuración válida.`);
  return EXIT.ok;
}

runCli("del resolver", main);
