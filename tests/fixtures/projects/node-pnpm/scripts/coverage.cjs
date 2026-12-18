// Simula un reporte json-summary de Istanbul; COVERAGE_PCT fija el porcentaje.
// También deja coverage/lcov.info, el formato que lee SonarQube (ADR 0017).
const fs = require("node:fs");
const pct = Number(process.env.COVERAGE_PCT ?? 85);
fs.mkdirSync("coverage", { recursive: true });
fs.writeFileSync("coverage/coverage-summary.json", JSON.stringify({ total: { lines: { pct } } }));
fs.writeFileSync("coverage/lcov.info", ["TN:", "SF:src/greeting.js", "DA:3,1", "LF:1", "LH:1", "end_of_record", ""].join("\n"));
