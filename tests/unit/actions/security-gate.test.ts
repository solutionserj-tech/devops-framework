import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { repoRoot } from "../resolver/helpers";

const policy = parse(readFileSync(path.join(repoRoot, "configs", "policies", "security.yml"), "utf8"));

/** Ejecuta el gate con la política real. Cada control lleva las severidades de sus hallazgos; null = sin severidad. */
function gate(reports: Record<string, (string | null)[]>, controls = "") {
  const dir = mkdtempSync(path.join(tmpdir(), "gate-"));
  for (const [control, severities] of Object.entries(reports)) {
    const results = severities.map((severity) => (severity ? { properties: { severity } } : {}));
    writeFileSync(path.join(dir, `${control}.sarif`), JSON.stringify({ runs: [{ results }] }));
  }
  const [summary, outputs] = [path.join(dir, "summary"), path.join(dir, "outputs")];
  const run = spawnSync(process.execPath, [path.join(repoRoot, ".github", "actions", "security-gate", "gate.mjs")], {
    encoding: "utf8",
    env: {
      ...process.env,
      POLICY: JSON.stringify(policy),
      SARIF_PATH: dir,
      CONTROLS: controls,
      GITHUB_STEP_SUMMARY: summary,
      GITHUB_OUTPUT: outputs,
    },
  });
  const read = (file: string) => (existsSync(file) ? readFileSync(file, "utf8") : "");
  return { ...run, summary: read(summary), outputs: read(outputs) };
}

it("la política solo usa severidades que existen", () => {
  expect(policy.gate.block).toEqual(["critical", "high"]);
});

describe("security-gate", () => {
  it("pasa sin hallazgos, o si ninguno bloquea", () => {
    const run = gate({ secrets: [], sca: ["medium", "low", "unknown"] });
    expect(run.status, run.stderr).toBe(0);
    expect(run.outputs).toBe("blocking=0\n");
    expect(run.summary).toContain("✅ Security gate: superado");
    expect(run.summary).toContain("| sca | 0 | 0 | 1 | 1 | 1 | 0 | ✅ |");
  });

  it.each(["critical", "high"])("bloquea con un hallazgo %s", (severity) => {
    const run = gate({ secrets: [], sca: [severity, "low"] });
    expect(run.status).toBe(1);
    expect(run.outputs).toBe("blocking=1\n");
    expect(run.stdout).toContain("::error title=Security gate::sca: 1 hallazgo bloquea.");
    expect(run.summary).toContain("❌ 1 bloquean");
  });

  it.each([null, "grave"])("bloquea si la severidad es %s", (severity) => {
    expect(gate({ secrets: [severity], sca: [] }).status).toBe(1);
  });

  it.each(["secrets", "sca"])("bloquea si falta %s, aunque nadie lo pida", (control) => {
    const run = gate(control === "sca" ? { secrets: [] } : { sca: [] });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(`${control}: no hay resultado`);
    expect(run.outputs).toBe("blocking=0\n");
  });

  it("exige los controles indicados", () => {
    expect(gate({ secrets: [], sca: [] }, "iac").stdout).toContain("iac: no hay resultado");
    expect(gate({ secrets: [], sca: [], iac: [] }, "iac").status).toBe(0);
  });

  it("evalúa también los resultados que nadie indicó", () => {
    expect(gate({ secrets: [], sca: [], iac: ["high"] }).status).toBe(1);
  });

  it("falla si un SARIF no se puede leer", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gate-"));
    for (const control of ["secrets", "sca"]) writeFileSync(path.join(dir, `${control}.sarif`), "{");
    const script = path.join(repoRoot, ".github", "actions", "security-gate", "gate.mjs");
    expect(spawnSync(process.execPath, [script], { env: { ...process.env, POLICY: JSON.stringify(policy), SARIF_PATH: dir } }).status).not.toBe(0);
  });
});
