/**
 * Plantillas de consumidor (SDF-29): idénticas a los ejemplos de §6 salvo ORG
 * (regla 0.5 del plan) y compatibles con el contrato del workflow central.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { repoRoot } from "../resolver/helpers";

const ORG = "solutionserj-tech";
const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
/** Quita los comentarios de cabecera del fixture literal. */
const body = (text: string) => text.replace(/^(#.*\n)+/, "");

const TEMPLATES = [{ template: "ci.yml", literal: "section-06-1-ci.yml" }];

describe.each(TEMPLATES)("docs/consumer-templates/$template", ({ template, literal }) => {
  const text = read("docs", "consumer-templates", template);
  const workflow = parse(text);

  it("es el ejemplo literal de la Propuesta con ORG sustituido", () => {
    const original = body(read("tests", "fixtures", "proposal", literal));
    expect(original).toContain("ORG/devops-framework/");
    expect(text).toBe(original.replaceAll("ORG/", `${ORG}/`));
  });

  for (const [jobName, job] of Object.entries(workflow.jobs) as [string, { uses: string; with?: object }][]) {
    describe(`job ${jobName}`, () => {
      const match = new RegExp(`^${ORG}/devops-framework/(\\.github/workflows/[^@]+)@v\\d+$`).exec(job.uses);

      it("llama a un workflow central por su tag mayor", () => {
        expect(match).not.toBeNull();
        expect(existsSync(path.join(repoRoot, match![1]!))).toBe(true);
      });

      it("solo usa inputs que el workflow central declara", () => {
        const central = parse(read(match![1]!));
        const inputs = central.on.workflow_call.inputs;
        for (const name of Object.keys(job.with ?? {})) expect(inputs).toHaveProperty(name);
      });

      it("concede los permisos que pide el contrato", () => {
        const contract = read("docs", "contracts", path.basename(match![1]!, ".yml") + ".md");
        const block = /## Permisos[\s\S]*?```yaml\n([\s\S]*?)```/.exec(contract)![1]!;
        const required = parse(block).permissions as Record<string, string>;
        for (const [scope, level] of Object.entries(required)) {
          expect(workflow.permissions[scope]).toBe(level);
        }
      });
    });
  }
});
