/** Reglas comunes a todas las Composite Actions de .github/actions/. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { repoRoot } from "../resolver/helpers";

const actionsDir = path.join(repoRoot, ".github", "actions");
const actions = readdirSync(actionsDir)
  .filter((d) => existsSync(path.join(actionsDir, d, "action.yml")))
  .map((name) => {
    const text = readFileSync(path.join(actionsDir, name, "action.yml"), "utf8");
    return { name, text, action: parse(text) };
  });

describe.each(actions)("$name", ({ name, text, action }) => {
  it("es una Composite Action con el nombre de su carpeta", () => {
    expect(action.name).toBe(name);
    expect(action.runs.using).toBe("composite");
  });

  it("solo referencia inputs declarados", () => {
    for (const [, input] of text.matchAll(/inputs\.([a-z-]+)/g)) expect(action.inputs).toHaveProperty(input!);
  });

  it("sus outputs salen de pasos que existen", () => {
    const ids = new Set(action.runs.steps.map((s: { id?: string }) => s.id).filter(Boolean));
    for (const out of Object.values(action.outputs ?? {}) as { value: string }[]) {
      const [, id] = /steps\.([a-z-]+)\.outputs/.exec(out.value) ?? [];
      expect(ids).toContain(id);
    }
  });

  it("no interpola expresiones dentro de los scripts (inyección)", () => {
    for (const step of action.runs.steps) if (step.run) expect(step.run).not.toContain("${{");
  });

  it("los pasos de shell declaran bash", () => {
    for (const step of action.runs.steps) if (step.run) expect(step.shell).toBe("bash");
  });

  it("tiene README", () => {
    expect(existsSync(path.join(actionsDir, name, "README.md"))).toBe(true);
  });
});

it("hay acciones que revisar", () => expect(actions.length).toBeGreaterThanOrEqual(6));
