import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const workflow = parse(readFileSync(path.join(repoRoot, ".github", "workflows", "secrets-scan.yml"), "utf8"));
const contract = readFileSync(path.join(repoRoot, "docs", "contracts", "secrets-scan.md"), "utf8");
const [checkout, scan, upload, gate] = workflow.jobs.secrets.steps;

describe("secrets-scan.yml", () => {
  it("es solo reutilizable y no tiene inputs con los que debilitarlo", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_call"]);
    expect(workflow.on.workflow_call.inputs).toBeUndefined();
  });

  it("parte de permisos mínimos y siempre bloquea", () => {
    expect(workflow.permissions).toEqual({ contents: "read" });
    expect(workflow.jobs.secrets.permissions).toBeUndefined();
    expect(workflow.jobs.secrets["continue-on-error"]).toBeUndefined();
  });

  it("descarga todo el historial y lo analiza con Gitleaks", () => {
    expect(checkout.with).toEqual({ "persist-credentials": false, "fetch-depth": 0 });
    expect(scan.uses).toBe(`solutionserj-tech/devops-framework/.github/actions/execute-scan@${frameworkRef}`);
    expect(scan.with).toEqual({ scanner: "gitleaks", control: "secrets" });
  });

  it("sube el SARIF antes de bloquear", () => {
    expect(upload.with).toMatchObject({ name: "sarif-secrets", "if-no-files-found": "error" });
    expect(gate.if).toBe("steps.scan.outputs.findings != '0'");
    expect(gate.run).toMatch(/exit 1\s*$/);
  });

  it("el contrato documenta sus outputs, permisos y artifact", () => {
    for (const output of Object.keys(workflow.on.workflow_call.outputs)) expect(contract).toContain(`| \`${output}\` |`);
    expect(contract).toContain("contents: read");
    expect(contract).toContain("sarif-secrets");
  });
});
