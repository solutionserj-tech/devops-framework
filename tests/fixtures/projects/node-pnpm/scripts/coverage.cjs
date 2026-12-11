// Simula un reporte json-summary de Istanbul; COVERAGE_PCT fija el porcentaje.
const fs = require("node:fs");
const pct = Number(process.env.COVERAGE_PCT ?? 85);
fs.mkdirSync("coverage", { recursive: true });
fs.writeFileSync("coverage/coverage-summary.json", JSON.stringify({ total: { lines: { pct } } }));
