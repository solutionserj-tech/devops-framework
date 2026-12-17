import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

describe.each([
  ["sca", "sca"],
  ["iac-scan", "iac"],
])("%s.yml", (name, control) => {
  const workflow = parse(readFileSync(path.join(repoRoot, ".github", "workflows", `${name}.yml`), "utf8"));
  const contract = readFileSync(path.join(repoRoot, "docs", "contracts", `${name}.md`), "utf8");
  const job = workflow.jobs[control];

  it("es solo reutilizable, sin inputs y con permisos mínimos", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_call"]);
    expect(workflow.on.workflow_call.inputs).toBeUndefined();
    expect(workflow.permissions).toEqual({ contents: "read" });
    expect(job.permissions).toBeUndefined();
  });

  it("analiza con Trivy y sube el SARIF para el gate, sin bloquear por los hallazgos", () => {
    const [checkout, scan, upload, ...rest] = job.steps;
    expect(checkout.with).toEqual({ "persist-credentials": false });
    expect(scan.uses).toBe(`solutionserj-tech/devops-framework/.github/actions/execute-scan@${frameworkRef}`);
    expect(scan.with).toEqual({ scanner: "trivy", control });
    expect(upload.with).toMatchObject({ name: `sarif-trivy-${control}`, "if-no-files-found": "error" });
    expect(rest).toEqual([]);
  });

  it("el contrato documenta sus outputs y su artifact", () => {
    for (const output of Object.keys(workflow.on.workflow_call.outputs)) expect(contract).toContain(`| \`${output}\` |`);
    expect(contract).toContain(`\`sarif-trivy-${control}\``);
  });
});
