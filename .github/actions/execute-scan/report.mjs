// Une los SARIF de un escáner en uno solo y publica el resultado.
//
//   node report.mjs <carpeta con los SARIF> <SARIF de salida>
//
// Cada resultado queda con su severidad en properties.severity: critical, high, medium,
// low o unknown. Si el escáner no la indica, como con los secretos, no se añade.
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const MAX_ANNOTATIONS = 10; // GitHub no muestra más por paso
const MAX_ROWS = 50;
const SEVERITIES = ["critical", "high", "medium", "low", "unknown"];

const [rawDir, output] = process.argv.slice(2);
const { SCANNER: scanner = "", CONTROL: control, SCAN_PATH: scanPath = "." } = process.env;
const title = control ? `${scanner} (${control})` : scanner;

const runs = readdirSync(rawDir)
  .filter((file) => file.endsWith(".sarif"))
  .sort()
  .flatMap((file) => JSON.parse(readFileSync(path.join(rawDir, file), "utf8")).runs);

if (runs.length === 0) {
  console.log(`::error title=${property(title)}::El escáner no generó ningún SARIF.`);
  process.exit(1);
}

const rules = [...new Map(runs.flatMap((run) => run.tool.driver.rules ?? []).map((rule) => [rule.id, rule])).values()];
const results = merge(runs.map((run) => (run.results ?? []).map(normalize))).sort((a, b) => rank(a) - rank(b));

mkdirSync(path.dirname(output), { recursive: true });
writeFileSync(
  output,
  JSON.stringify({
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{ tool: { driver: { ...runs[0].tool.driver, rules } }, results }],
  }),
);

const findings = results.map(describe);
findings.slice(0, MAX_ANNOTATIONS).forEach(annotate);
console.log(`${title}: ${total(findings)}.`);
write(process.env.GITHUB_STEP_SUMMARY, summary(findings));
write(process.env.GITHUB_OUTPUT, `sarif=${output}\nfindings=${findings.length}\n`);

/** Rutas desde la raíz del repositorio, y sin los datos del commit: el mensaje puede contener el secreto. */
function normalize({ ruleIndex: _index, partialFingerprints, ...result }) {
  for (const { physicalLocation } of result.locations ?? []) {
    const artifact = physicalLocation?.artifactLocation;
    if (artifact?.uri) physicalLocation.artifactLocation = { uri: path.posix.join(scanPath, artifact.uri) };
  }
  const severity = fields(result).Severity?.toLowerCase();
  if (SEVERITIES.includes(severity)) result.properties = { ...result.properties, severity };
  const commitSha = partialFingerprints?.commitSha;
  return commitSha ? { ...result, partialFingerprints: { commitSha } } : result;
}

/**
 * Un hallazgo puede estar en varios análisis, como el historial y los archivos actuales: se
 * conserva el primero. Dentro de un análisis no se descarta nada, porque dos paquetes pueden
 * tener la misma vulnerabilidad en la misma línea del lockfile.
 */
function merge(analyses) {
  const seen = new Set();
  return analyses.flatMap((analysis) => {
    const fresh = analysis.filter((result) => !seen.has(location(result)));
    for (const result of fresh) seen.add(location(result));
    return fresh;
  });
}

function location(result) {
  const { artifactLocation, region } = result.locations?.[0]?.physicalLocation ?? {};
  return JSON.stringify([result.ruleId, artifactLocation?.uri, region?.startLine, region?.startColumn]);
}

/** Lo más grave primero. Sin severidad cuenta como lo más grave. */
function rank(result) {
  return SEVERITIES.indexOf(result.properties?.severity);
}

/** Trivy describe cada hallazgo con líneas "Clave: valor". */
function fields(result) {
  const lines = (result.message?.text ?? "").split("\n");
  return Object.fromEntries(lines.map((line) => line.split(/: (.*)/s).slice(0, 2)));
}

function describe(result) {
  const { artifactLocation, region } = result.locations?.[0]?.physicalLocation ?? {};
  const { Package: name, "Installed Version": installed, "Fixed Version": fixed, Message: message } = fields(result);
  return {
    rule: result.ruleId,
    severity: result.properties?.severity,
    file: artifactLocation?.uri ?? "",
    line: region?.startLine ?? 1,
    commit: result.partialFingerprints?.commitSha?.slice(0, 7),
    detail: name ? `${name} ${installed}, ${fixed ? `corregido en ${fixed}` : "sin corrección publicada"}` : message,
  };
}

function annotate({ rule, severity, file, line, commit, detail }) {
  const level = severity === undefined || severity === "critical" || severity === "high" ? "error" : "warning";
  const message = [`${rule} en ${file}:${line}${commit ? ` (commit ${commit})` : ""}`, severity, detail].filter(Boolean).join(" · ");
  console.log(`::${level} title=${property(title)},file=${property(file)},line=${line}::${data(message)}`);
}

function summary(all) {
  if (all.length === 0) return `### ✅ ${title}: sin hallazgos\n`;
  const rows = all
    .slice(0, MAX_ROWS)
    .map(
      ({ rule, severity, file, line, commit, detail }) =>
        `| ${severity ?? "—"} | ${cell(rule)} | ${cell(`${file}:${line}`)} | ${commit ?? "—"} | ${detail ? cell(detail) : "—"} |`,
    );
  const rest = all.length > MAX_ROWS ? `\nY ${all.length - MAX_ROWS} más, en el SARIF.\n` : "";
  const count = SEVERITIES.map((name) => [all.filter(({ severity }) => severity === name).length, name])
    .filter(([amount]) => amount > 0)
    .map((pair) => pair.join(" "))
    .join(", ");
  return `### ⚠️ ${title}: ${total(all)}${count && ` (${count})`}\n\n| Severidad | Regla | Ubicación | Commit | Detalle |\n|---|---|---|---|---|\n${rows.join("\n")}\n${rest}`;
}

function total({ length }) {
  return `${length} ${length === 1 ? "hallazgo" : "hallazgos"}`;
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
