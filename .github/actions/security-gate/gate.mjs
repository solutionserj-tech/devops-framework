// Aplica la política de seguridad a los SARIF de execute-scan (ADR 0015).
//
//   POLICY=<política en JSON> SARIF_PATH=<carpeta> CONTROLS="iac" node gate.mjs
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const SEVERITIES = ["critical", "high", "medium", "low", "unknown"];
const { POLICY, SARIF_PATH: dir, CONTROLS = "" } = process.env;
const { rules, gate } = JSON.parse(POLICY);

// Un control obligatorio en la política (security.<control>: true) siempre debe dejar su resultado.
const mandatory = rules.filter((rule) => rule.equals === true).flatMap(({ path: key }) => /^security\.(\w+)$/.exec(key)?.[1] ?? []);
const delivered = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(".sarif")).map((file) => path.basename(file, ".sarif")) : [];
const controls = [...new Set([...mandatory, ...CONTROLS.split(/\s+/).filter(Boolean), ...delivered])].map(evaluate);

const blocking = controls.reduce((sum, control) => sum + control.blocking, 0);
write(process.env.GITHUB_OUTPUT, `blocking=${blocking}\n`);
write(process.env.GITHUB_STEP_SUMMARY, summary());
for (const { name, missing, blocking: amount } of controls) {
  if (missing) error(`${name}: no hay resultado. El control no se ejecutó o no pudo analizar; revisa su job.`);
  else if (amount > 0) error(`${name}: ${amount} ${amount === 1 ? "hallazgo bloquea" : "hallazgos bloquean"}. El detalle está en el job del control.`);
}
if (controls.every(passes)) console.log("Ningún hallazgo bloquea.");
else process.exitCode = 1;

function evaluate(name) {
  if (!delivered.includes(name)) return { name, missing: true, blocking: 0 };
  const { runs } = JSON.parse(readFileSync(path.join(dir, `${name}.sarif`), "utf8"));
  const severities = runs.flatMap((run) => run.results).map((result) => result.properties?.severity);
  const count = (severity) => severities.filter((value) => value === severity).length;
  return {
    name,
    counts: [...SEVERITIES.map(count), severities.filter((value) => !SEVERITIES.includes(value)).length],
    // Sin una severidad conocida no se puede descartar que sea grave: bloquea.
    blocking: severities.filter((value) => !SEVERITIES.includes(value) || gate.block.includes(value)).length,
  };
}

function passes({ missing, blocking: amount }) {
  return !missing && amount === 0;
}

function summary() {
  const header = ["Control", ...SEVERITIES, "sin severidad", "Resultado"];
  const rows = controls.map((control) => [
    control.name,
    ...(control.counts ?? Array(SEVERITIES.length + 1).fill("—")),
    control.missing ? "❌ sin resultado" : control.blocking > 0 ? `❌ ${control.blocking} bloquean` : "✅",
  ]);
  const table = [header, header.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");
  const title = controls.every(passes) ? "✅ Security gate: superado" : "❌ Security gate: bloqueado";
  return `### ${title}\n\n${table}\n\nBloquean: ${gate.block.join(", ")} y los hallazgos sin severidad, como los secretos.\n`;
}

function error(message) {
  console.log(`::error title=Security gate::${message}`);
}
function write(file, text) {
  if (file) appendFileSync(file, text);
}
