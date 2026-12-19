/**
 * sast.yml (SDF-49, ADR 0018): el análisis de sonarqube.yml con sus vulnerabilidades en SARIF.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
const workflowText = read(".github", "workflows", "sast.yml");
const { on, permissions, jobs } = parse(workflowText);
const sonarqube = parse(read(".github", "workflows", "sonarqube.yml"));

function contractRows(section: string): string[] {
  const contract = read("docs", "contracts", "sast.md");
  return [...contract.split(`## ${section}`)[1]!.split("\n## ")[0]!.matchAll(/^\| `([A-Za-z_-]+)` \|/gm)].map(([, row]) => row!).sort();
}

describe("sast.yml", () => {
  it("es solo reutilizable, con permisos mínimos", () => {
    expect(Object.keys(on)).toEqual(["workflow_call"]);
    expect(permissions).toEqual({ contents: "read" });
  });

  it("es el análisis de sonarqube.yml con sarif: un único análisis (ADR 0009)", () => {
    expect(Object.keys(jobs)).toEqual(["sonarqube"]);
    expect(jobs.sonarqube.uses).toBe(`solutionserj-tech/devops-framework/.github/workflows/sonarqube.yml@${frameworkRef}`);
    expect(jobs.sonarqube.with).toEqual({
      "config-file": "${{ inputs.config-file }}",
      "working-directory": "${{ inputs.working-directory }}",
      "runs-on": "${{ inputs.runs-on }}",
      sarif: true,
    });
  });

  it("sus inputs existen en sonarqube.yml, con los mismos valores por defecto", () => {
    for (const [name, input] of Object.entries(on.workflow_call.inputs)) {
      expect(sonarqube.on.workflow_call.inputs[name]).toMatchObject({ type: (input as { type: string }).type, default: (input as { default: unknown }).default });
    }
  });

  it("pasa el token explícitamente", () => {
    expect(on.workflow_call.secrets).toEqual({ SONAR_TOKEN: expect.objectContaining({ required: false }) });
    expect(jobs.sonarqube.secrets).toEqual({ SONAR_TOKEN: "${{ secrets.SONAR_TOKEN }}" });
  });

  it("su contrato documenta inputs, secrets y jobs", () => {
    expect(contractRows("Inputs")).toEqual(Object.keys(on.workflow_call.inputs).sort());
    expect(contractRows("Secrets")).toEqual(Object.keys(on.workflow_call.secrets).sort());
    expect(contractRows("Jobs")).toEqual(["sonarqube"]);
  });
});
