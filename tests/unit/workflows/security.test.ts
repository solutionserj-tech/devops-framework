import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
const { on, permissions, jobs } = parse(read(".github", "workflows", "security.yml"));
const call = on.workflow_call;
const contract = read("docs", "contracts", "security.md");
const central = (name: string) => `solutionserj-tech/devops-framework/.github/workflows/${name}.yml@${frameworkRef}`;

describe("security.yml", () => {
  it("es solo reutilizable y parte de permisos mínimos", () => {
    expect(Object.keys(on)).toEqual(["workflow_call"]);
    expect(permissions).toEqual({ contents: "read" });
  });

  it("acepta los inputs de §6.2 y distingue 'no informado' de false", () => {
    const example = parse(read("tests", "fixtures", "proposal", "section-06-2-security.yml")).jobs.security.with;
    for (const name of Object.keys(example)) expect(call.inputs[name]).toMatchObject({ type: "string", required: false, default: "" });
  });

  it("pasa todos sus inputs a validate-config", () => {
    const { with: inputs } = jobs.resolve.steps[0];
    expect(inputs).toEqual(Object.fromEntries(Object.keys(call.inputs).map((name) => [name, `\${{ inputs.${name} }}`])));
  });

  it.each([
    ["secrets", "secrets-scan"],
    ["sca", "sca"],
  ])("%s es obligatorio: no depende de la configuración ni tiene condición", (job, workflow) => {
    expect(jobs[job]).toEqual({ name: job, uses: central(workflow) });
  });

  it("iac depende de la configuración, y el gate lo exige solo si está activo", () => {
    expect(jobs.iac).toMatchObject({ needs: "resolve", if: "needs.resolve.outputs.iac == 'true'", uses: central("iac-scan") });
    expect(jobs.gate.with.controls).toBe("${{ needs.resolve.outputs.iac == 'true' && 'iac' || '' }}");
  });

  it("el gate espera a todos los jobs y corre aunque alguno falle", () => {
    expect(jobs.gate.uses).toBe(central("security-gate"));
    expect([...jobs.gate.needs, "gate"].sort()).toEqual(Object.keys(jobs).sort());
    expect(jobs.gate.if).toBe("${{ !cancelled() }}");
  });

  it("el contrato documenta exactamente sus inputs, outputs y jobs", () => {
    const rows = (section: string) =>
      [...contract.split(`## ${section}`)[1]!.split("\n## ")[0]!.matchAll(/^\| `([a-z-]+)` \|/gm)].map(([, name]) => name).sort();
    expect(rows("Inputs")).toEqual(Object.keys(call.inputs).sort());
    expect(rows("Outputs")).toEqual(Object.keys(call.outputs).sort());
    expect(rows("Jobs")).toEqual(Object.keys(jobs).sort());
  });
});
