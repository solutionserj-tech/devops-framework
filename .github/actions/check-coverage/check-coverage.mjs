// Compara la cobertura de líneas con el umbral (ADR 0010). Se ejecuta en la raíz del proyecto.
import { appendFileSync, readFileSync } from "node:fs";

const REPORT = "coverage/coverage-summary.json";

const threshold = Number.parseFloat(process.env.THRESHOLD ?? "");
const covered = readLineCoverage();

if (Number.isNaN(threshold)) {
  fail("El umbral de coverage no es un número. Revisa ci.tests.coverage.threshold en .devops/config.yml.");
} else if (covered === undefined) {
  fail(`No se encontró la cobertura de líneas en ${REPORT}. Genera el reporte json-summary de Istanbul (Jest y Vitest lo incluyen como reporter).`);
} else {
  const passed = covered >= threshold;
  const result = `Coverage de líneas: ${covered} % · umbral ${threshold} %`;
  summarize(`### ${passed ? "✅" : "❌"} ${result}\n`);
  if (passed) console.log(result);
  else fail(`${result}. Añade pruebas o ajusta ci.tests.coverage.threshold en .devops/config.yml.`);
}

function readLineCoverage() {
  try {
    const percentage = JSON.parse(readFileSync(REPORT, "utf8")).total.lines.pct;
    return typeof percentage === "number" ? percentage : undefined;
  } catch {
    return undefined;
  }
}

function summarize(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
}

function fail(message) {
  console.log(`::error title=Coverage::${message.replaceAll("%", "%25")}`);
  process.exitCode = 1;
}
