/** Fijación de referencias internas en la release (ADR 0003 §2, SDF-31). */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { repoRoot } from "../resolver/helpers";

const FRAMEWORK = "solutionserj-tech/devops-framework";
const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";

const workflow = (ref: string) => `# Las referencias internas apuntan a @main.
jobs:
  a:
    uses: ${FRAMEWORK}/.github/workflows/otro.yml@${ref} # comentario
  b:
    steps:
      - uses: actions/checkout@${SHA} # v7.0.1
      - uses: ./.github/actions/local
      - id: x
        uses: "${FRAMEWORK}/.github/actions/validate-config@${ref}"
`;
const action = (ref: string) => `runs:
  steps:
    - uses: ${FRAMEWORK}/.github/actions/setup-project@${ref}
`;

let root: string;
const workflowFile = () => path.join(root, ".github", "workflows", "ci.yml");
const actionFile = () => path.join(root, ".github", "actions", "demo", "action.yml");
const run = (...args: string[]) =>
  spawnSync(process.execPath, [path.join(repoRoot, "scripts", "pin-refs.mjs"), ...args, "--root", root], {
    encoding: "utf8",
  });

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "pin-refs-"));
  mkdirSync(path.dirname(workflowFile()), { recursive: true });
  mkdirSync(path.dirname(actionFile()), { recursive: true });
  mkdirSync(path.join(root, ".github", "actions", "solo-readme"));
  writeFileSync(workflowFile(), workflow("main"));
  writeFileSync(actionFile(), action("main"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("pin-refs", () => {
  it("fija solo las referencias internas, en workflows y acciones", () => {
    const result = run("v1.2.3");
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(workflowFile(), "utf8")).toBe(workflow("v1.2.3"));
    expect(readFileSync(actionFile(), "utf8")).toBe(action("v1.2.3"));
  });

  it.each(["v1", "1.2.3", "main", "v1.2.3-rc.1", "v01.2.3"])("rechaza '%s': exige una versión exacta", (tag) => {
    expect(run(tag).status).toBe(1);
    expect(readFileSync(workflowFile(), "utf8")).toBe(workflow("main"));
  });

  it("falla sin escribir nada si alguna referencia no está en @main", () => {
    writeFileSync(actionFile(), action("v0.9.0"));
    const result = run("v1.2.3");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(".github/actions/demo/action.yml: @v0.9.0");
    expect(readFileSync(workflowFile(), "utf8")).toBe(workflow("main"));
  });
});
