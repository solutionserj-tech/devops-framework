/**
 * Code Quality (SDF-56): code-quality.yml coordina lint.yml y coverage.yml, que son envoltorios
 * de los mismos jobs de ci.yml (ADR 0010). Se comprueba que no dupliquen ni cambien la lógica.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
const workflow = (name: string) => parse(read(".github", "workflows", `${name}.yml`));

function contractRows(name: string, section: string): string[] {
  const contract = read("docs", "contracts", `${name}.md`);
  return [...contract.split(`## ${section}`)[1]!.split("\n## ")[0]!.matchAll(/^\| `([a-z-]+)` \|/gm)].map(([, row]) => row!).sort();
}

const ci = workflow("ci");
const ciInputs = ci.on.workflow_call.inputs;

/** Cada envoltorio: el job de ci.yml que reproduce y el flag que lo activa. */
const WRAPPERS = { lint: "ci.lint", coverage: "ci.tests.coverage" } as const;

describe.each(["lint", "coverage", "code-quality"])("%s.yml", (name) => {
  const { on, permissions, jobs } = workflow(name);

  it("es solo reutilizable, con permisos mínimos", () => {
    expect(Object.keys(on)).toEqual(["workflow_call"]);
    expect(permissions).toEqual({ contents: "read" });
    for (const job of Object.values(jobs) as { permissions?: unknown }[]) expect(job.permissions).toBeUndefined();
  });

  it("acepta los mismos inputs que ci.yml", () => {
    expect(on.workflow_call.inputs).toEqual(ciInputs);
  });

  it("pasa todos sus inputs a validate-config", () => {
    const step = jobs.resolve.steps.find((s: { id?: string }) => s.id === "config");
    expect(step.uses).toBe(`solutionserj-tech/devops-framework/.github/actions/validate-config@${frameworkRef}`);
    for (const input of Object.keys(ciInputs)) expect(step.with[input]).toBe(`\${{ inputs.${input} }}`);
  });

  it("su contrato documenta inputs, outputs y jobs", () => {
    expect(contractRows(name, "Inputs")).toEqual(Object.keys(on.workflow_call.inputs).sort());
    expect(contractRows(name, "Outputs")).toEqual(Object.keys(on.workflow_call.outputs ?? {}).sort());
    expect(contractRows(name, "Jobs")).toEqual(Object.keys(jobs).sort());
  });
});

describe.each(Object.entries(WRAPPERS))("%s.yml reutiliza el job de ci.yml", (name, flag) => {
  const { jobs } = workflow(name);
  const job = jobs[name];

  it("tiene solo resolve y el control", () => {
    expect(Object.keys(jobs).sort()).toEqual([name, "resolve"].sort());
  });

  it("los mismos pasos, matrix, nombre y timeout que en ci.yml", () => {
    for (const key of ["name", "needs", "strategy", "timeout-minutes", "steps"]) expect(job[key]).toEqual(ci.jobs[name][key]);
  });

  it("se activa con el mismo flag, sin depender de workflows.ci", () => {
    expect(job.if).toBe(`fromJSON(needs.resolve.outputs.config).${flag}.enabled`);
  });

  it("si está desactivado, resolve lo avisa en el summary", () => {
    const step = jobs.resolve.steps.find((s: { if?: string }) => s.if === `!fromJSON(steps.config.outputs.config).${flag}.enabled`);
    expect(step.run).toContain("::notice");
    expect(step.run).toContain("$GITHUB_STEP_SUMMARY");
  });
});

describe("code-quality.yml", () => {
  const { jobs } = workflow("code-quality");

  it("tiene resolve y delega en lint.yml y coverage.yml", () => {
    expect(Object.keys(jobs).sort()).toEqual(["coverage", "lint", "resolve"]);
  });

  it.each(Object.keys(WRAPPERS))("%s: llama al reusable con todos sus inputs", (name) => {
    const job = jobs[name];
    expect(job.uses).toBe(`solutionserj-tech/devops-framework/.github/workflows/${name}.yml@${frameworkRef}`);
    expect(job.needs).toBe("resolve");
    for (const input of Object.keys(ciInputs)) expect(job.with[input]).toBe(`\${{ inputs.${input} }}`);
  });

  it.each(Object.keys(WRAPPERS))("%s: solo corre si Code Quality está activo y CI no (ADR 0010)", (name) => {
    expect(jobs[name].if).toBe("needs.resolve.outputs.enabled == 'true' && needs.resolve.outputs.own == 'true'");
  });

  it("compara workflows.* como texto (null == false es true en las expresiones)", () => {
    const { enabled, own } = jobs.resolve.outputs;
    expect(enabled).toContain("toJSON(fromJSON(steps.config.outputs.config).workflows.code-quality) != 'false'");
    expect(own).toContain("toJSON(fromJSON(steps.config.outputs.config).workflows.ci) == 'false'");
  });
});
