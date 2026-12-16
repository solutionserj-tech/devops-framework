// Compara la cobertura de líneas con el umbral (ADR 0010). Se ejecuta en la raíz del proyecto.
import { appendFileSync, readFileSync } from "node:fs";

/** Reportes admitidos y cómo obtener de cada uno el porcentaje de líneas cubiertas. */
const REPORTS = {
  // json-summary de Istanbul (Node.js)
  "coverage/coverage-summary.json": (report) => report.total.lines.pct,
  // JSON de coverage.py (Python). `percent_covered` no sirve: con branch coverage mezcla líneas y ramas.
  "coverage/coverage.json": ({ totals }) => truncate((100 * totals.covered_lines) / totals.num_statements),
};

const threshold = Number.parseFloat(process.env.THRESHOLD ?? "");
const covered = readLineCoverage();

if (Number.isNaN(threshold)) {
  fail("El umbral de coverage no es un número. Revisa ci.tests.coverage.threshold en .devops/config.yml.");
} else if (covered === undefined) {
  fail(`No se encontró la cobertura de líneas en ${Object.keys(REPORTS).join(" ni en ")}. Genera el reporte json-summary de Istanbul (Node.js) o el JSON de coverage.py (Python).`);
} else {
  const passed = covered >= threshold;
  const result = `Coverage de líneas: ${covered} % · umbral ${threshold} %`;
  summarize(`### ${passed ? "✅" : "❌"} ${result}\n`);
  if (passed) console.log(result);
  else fail(`${result}. Añade pruebas o ajusta ci.tests.coverage.threshold en .devops/config.yml.`);
}

function readLineCoverage() {
  for (const [file, lineCoverage] of Object.entries(REPORTS)) {
    try {
      const percentage = lineCoverage(JSON.parse(readFileSync(file, "utf8")));
      if (Number.isFinite(percentage)) return percentage;
    } catch {
      // No existe o no tiene ese formato: se prueba el siguiente.
    }
  }
  return undefined;
}

/** Trunca a dos decimales: 79,996 % no debe pasar un umbral de 80 %. */
function truncate(percentage) {
  return Math.floor(percentage * 100) / 100;
}

function summarize(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
}

function fail(message) {
  console.log(`::error title=Coverage::${message.replaceAll("%", "%25")}`);
  process.exitCode = 1;
}
