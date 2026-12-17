import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
const load = (name: string) => parse(read(".github", "workflows", `${name}.yml`));
const workflow = load("security-gate");
const contract = read("docs", "contracts", "security-gate.md");
const [download, gate] = workflow.jobs.gate.steps;

describe("security-gate.yml", () => {
  it("es solo reutilizable, con permisos mínimos y sin forma de relajar la política", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_call"]);
    expect(Object.keys(workflow.on.workflow_call.inputs)).toEqual(["controls"]);
    expect(workflow.permissions).toEqual({ contents: "read" });
    expect(workflow.jobs.gate["continue-on-error"]).toBeUndefined();
  });

  it("evalúa la carpeta donde descarga los SARIF", () => {
    expect(download.with).toEqual({ pattern: "sarif-*", "merge-multiple": true, path: gate.with.path });
    expect(gate.uses).toBe(`solutionserj-tech/devops-framework/.github/actions/security-gate@${frameworkRef}`);
    expect(gate.with.controls).toBe("${{ inputs.controls }}");
  });

  it.each([
    ["secrets-scan", "secrets"],
    ["sca", "sca"],
    ["iac-scan", "iac"],
  ])("%s.yml deja su resultado donde el gate lo busca", (name, control) => {
    const steps = load(name).jobs[control].steps as { id?: string; with?: Record<string, string> }[];
    expect(steps.find(({ id }) => id === "scan")!.with!.control).toBe(control);
    expect(steps.some((step) => step.with?.name === `sarif-${control}`)).toBe(true);
  });

  it("el contrato documenta sus inputs y outputs", () => {
    const { inputs, outputs } = workflow.on.workflow_call;
    for (const name of [...Object.keys(inputs), ...Object.keys(outputs)]) expect(contract).toContain(`| \`${name}\` |`);
  });
});
