// Une los SARIF de un escáner en uno solo y publica el resultado.
//
//   node report.mjs <carpeta con los SARIF> <SARIF de salida>
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const MAX_ANNOTATIONS = 10; // GitHub no muestra más por paso
const MAX_ROWS = 50;

const [rawDir, output] = process.argv.slice(2);
const { SCANNER: scanner = "", SCAN_PATH: scanPath = "." } = process.env;

const runs = readdirSync(rawDir)
  .filter((file) => file.endsWith(".sarif"))
  .sort()
  .flatMap((file) => JSON.parse(readFileSync(path.join(rawDir, file), "utf8")).runs);

if (runs.length === 0) {
  console.log(`::error title=${scanner}::El escáner no generó ningún SARIF.`);
  process.exit(1);
}

// Un mismo hallazgo puede venir de varios análisis, como el historial y los archivos actuales.
const results = unique(runs.flatMap((run) => run.results ?? []).map(normalize), (result) => {
  const { rule, file, line, column } = describe(result);
  return JSON.stringify([rule, file, line, column]);
});
const driver = runs[0].tool.driver;
const rules = unique(runs.flatMap((run) => run.tool.driver.rules ?? []), (rule) => rule.id);

mkdirSync(path.dirname(output), { recursive: true });
writeFileSync(
  output,
  JSON.stringify({
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{ tool: { driver: { ...driver, rules } }, results }],
  }),
);

for (const result of results.slice(0, MAX_ANNOTATIONS)) annotate(describe(result));
console.log(`${scanner}: ${results.length} hallazgos.`);
write(process.env.GITHUB_STEP_SUMMARY, summary(results.map(describe)));
write(process.env.GITHUB_OUTPUT, `sarif=${output}\nfindings=${results.length}\n`);

/** Rutas desde la raíz del repositorio, y sin los datos del commit: el mensaje puede contener el secreto. */
function normalize({ ruleIndex: _index, partialFingerprints, ...result }) {
  const commitSha = partialFingerprints?.commitSha;
  for (const { physicalLocation } of result.locations ?? []) {
    const artifact = physicalLocation?.artifactLocation;
    if (artifact?.uri) artifact.uri = path.posix.join(scanPath, artifact.uri);
  }
  return commitSha ? { ...result, partialFingerprints: { commitSha } } : result;
}

function describe(result) {
  const { artifactLocation, region } = result.locations?.[0]?.physicalLocation ?? {};
  return {
    rule: result.ruleId,
    file: artifactLocation?.uri ?? "",
    line: region?.startLine ?? 1,
    column: region?.startColumn,
    commit: result.partialFingerprints?.commitSha?.slice(0, 7),
  };
}

function unique(items, key) {
  const byKey = new Map();
  // Se conserva el que indica el commit: dice desde cuándo está el hallazgo.
  for (const item of items) {
    const id = key(item);
    if (!byKey.has(id) || (!byKey.get(id).partialFingerprints && item.partialFingerprints)) byKey.set(id, item);
  }
  return [...byKey.values()];
}

function annotate({ rule, file, line, commit }) {
  const message = `${rule} en ${file}:${line}${commit ? ` (commit ${commit})` : ""}`;
  console.log(`::error title=${property(scanner)},file=${property(file)},line=${line}::${data(message)}`);
}

function summary(findings) {
  if (findings.length === 0) return `### ✅ ${scanner}: sin hallazgos\n`;
  const rows = findings
    .slice(0, MAX_ROWS)
    .map(({ rule, file, line, commit }) => `| ${cell(rule)} | ${cell(`${file}:${line}`)} | ${commit ?? "—"} |`);
  const rest = findings.length > MAX_ROWS ? `\nY ${findings.length - MAX_ROWS} más, en el SARIF.\n` : "";
  return `### ❌ ${scanner}: ${findings.length} hallazgos\n\n| Regla | Ubicación | Commit |\n|---|---|---|\n${rows.join("\n")}\n${rest}`;
}

// Los nombres de archivo vienen del repositorio analizado: no deben romper la tabla ni crear comandos.
function cell(text) {
  const escaped = text.replace(/[&<>|`\r\n]/g, (char) => `&#${char.charCodeAt(0)};`);
  return `<code>${escaped}</code>`;
}
function data(text) {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}
function property(text) {
  return data(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
}
function write(file, text) {
  if (file) appendFileSync(file, text);
}
