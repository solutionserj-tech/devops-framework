/**
 * Reglas sobre los `uses:` del framework (ADR 0003 §2, convenciones del plan §2).
 *
 * - Referencias al propio framework: completas y con `@main` en el código fuente
 *   (la release las fija al tag y lo comprueba con FRAMEWORK_REF, docs/releasing.md).
 *   `./` solo en workflows de self-test.
 * - Acciones de terceros: fijadas por SHA completo.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const FRAMEWORK = "solutionserj-tech/devops-framework/";

interface Use {
  file: string;
  uses: string;
}

function collectUses(file: string): Use[] {
  const doc = parse(readFileSync(file, "utf8")) ?? {};
  const rel = path.relative(repoRoot, file).split(path.sep).join("/");
  const found: Use[] = [];
  const steps = (list: unknown) => {
    for (const s of Array.isArray(list) ? list : []) if (s?.uses) found.push({ file: rel, uses: s.uses });
  };
  for (const job of Object.values(doc.jobs ?? {}) as { uses?: string; steps?: unknown }[]) {
    if (job?.uses) found.push({ file: rel, uses: job.uses });
    steps(job?.steps);
  }
  steps(doc.runs?.steps);
  return found;
}

const workflowsDir = path.join(repoRoot, ".github", "workflows");
const actionsDir = path.join(repoRoot, ".github", "actions");
const files = [
  ...readdirSync(workflowsDir).filter((f) => /\.ya?ml$/.test(f)).map((f) => path.join(workflowsDir, f)),
  ...readdirSync(actionsDir)
    .map((d) => path.join(actionsDir, d, "action.yml"))
    .filter(existsSync),
];
const all = files.flatMap(collectUses);
const isSelfTest = (file: string) => /^\.github\/workflows\/self-test[^/]*\.ya?ml$/.test(file);

describe("uses: del framework", () => {
  it("hay archivos que revisar", () => expect(all.length).toBeGreaterThan(0));

  it.each(all.filter((u) => u.uses.startsWith("./")))("$file → $uses: ./ solo en self-test", ({ file }) => {
    expect(isSelfTest(file)).toBe(true);
  });

  it.each(all.filter((u) => u.uses.startsWith(FRAMEWORK)))(`$file → $uses: referencia interna en @${frameworkRef}`, ({ uses }) => {
    expect(uses.split("@")[1]).toBe(frameworkRef);
  });

  it.each(all.filter((u) => !u.uses.startsWith("./") && !u.uses.startsWith(FRAMEWORK)))(
    "$file → $uses: tercero fijado por SHA",
    ({ uses }) => {
      expect(uses).toMatch(/@[0-9a-f]{40}$/);
    },
  );
});

describe("workflows del framework (repositorio público, ADR 0002)", () => {
  it.each(readdirSync(workflowsDir).filter((f) => /\.ya?ml$/.test(f)))("%s no usa pull_request_target", (file) => {
    const doc = parse(readFileSync(path.join(workflowsDir, file), "utf8"));
    const events = typeof doc.on === "string" ? [doc.on] : Array.isArray(doc.on) ? doc.on : Object.keys(doc.on ?? {});
    expect(events).not.toContain("pull_request_target");
  });
});
