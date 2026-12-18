/** variables-scan.yml, environment-validation.yml y config-validation.yml (SDF-57, ADR 0016). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { MAX_NAMES } from "../../../scripts/src/variables/check";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
const workflow = (name: string) => parse(read(".github", "workflows", `${name}.yml`));
const action = (name: string) => `solutionserj-tech/devops-framework/.github/actions/${name}@${frameworkRef}`;
const checkVariables = parse(read(".github", "actions", "check-variables", "action.yml"));

interface Step {
  id?: string;
  uses?: string;
  if?: string;
  env?: Record<string, string>;
  with?: Record<string, string>;
}

const VALIDATORS = { "variables-scan": "variables", "environment-validation": "environment" } as const;

/** Inputs, outputs y jobs documentados en las tablas del contrato. */
function contractRows(name: string, section: string): string[] {
  const contract = read("docs", "contracts", `${name}.md`);
  return [...contract.split(`## ${section}`)[1]!.split("\n## ")[0]!.matchAll(/^\| `([a-z-]+)` \|/gm)].map(([, row]) => row!).sort();
}

describe.each(Object.entries(VALIDATORS))("%s", (name, jobName) => {
  const { on, permissions, jobs } = workflow(name);
  const steps: Step[] = jobs[jobName].steps;
  const present = steps.find((step) => step.id === "present")!;

  it("es solo reutilizable, con permisos mínimos", () => {
    expect(Object.keys(on)).toEqual(["workflow_call"]);
    expect(permissions).toEqual({ contents: "read" });
    expect(on.workflow_call.inputs["check-secrets"]).toMatchObject({ type: "boolean", default: false });
  });

  it("ningún valor llega al runner: no hay toJSON(vars) ni toJSON(secrets)", () => {
    const text = read(".github", "workflows", `${name}.yml`);
    expect(text).not.toMatch(/toJSON\(\s*(vars|secrets)\s*\)/);
    for (const step of steps) {
      for (const [variable, value] of Object.entries(step.env ?? {})) {
        if (/\b(vars|secrets)\[/.test(value)) expect(value, variable).toMatch(/!= '' \}\}$/);
      }
    }
  });

  it(`tiene un hueco por nombre: ${MAX_NAMES} variables y ${MAX_NAMES} secretos`, () => {
    for (let i = 0; i < MAX_NAMES; i++) {
      expect(present.env![`V${i}`]).toBe(`\${{ vars[fromJSON(steps.plan.outputs.vars)[${i}]] != '' }}`);
      expect(present.env![`S${i}`]).toBe(`\${{ inputs.check-secrets && secrets[fromJSON(steps.plan.outputs.secrets)[${i}]] != '' }}`);
    }
    expect(Object.keys(present.env!).filter((key) => /^[VS]\d+$/.test(key))).toHaveLength(2 * MAX_NAMES);
  });

  it("check-variables recibe solo inputs que declara", () => {
    for (const step of steps.filter((s) => s.uses === action("check-variables"))) {
      for (const input of Object.keys(step.with ?? {})) expect(checkVariables.inputs).toHaveProperty(input);
    }
  });

  it("el contrato documenta exactamente sus inputs, outputs y jobs", () => {
    expect(contractRows(name, "Inputs")).toEqual(Object.keys(on.workflow_call.inputs).sort());
    expect(contractRows(name, "Outputs")).toEqual(Object.keys(on.workflow_call.outputs).sort());
    expect(contractRows(name, "Jobs")).toEqual(Object.keys(jobs).sort());
  });
});

it("los dos workflows comprueban la presencia de la misma forma", () => {
  const presentOf = (name: keyof typeof VALIDATORS) =>
    (workflow(name).jobs[VALIDATORS[name]].steps as Step[]).find((step) => step.id === "present");
  expect(presentOf("environment-validation")).toEqual(presentOf("variables-scan"));
});

describe("environment-validation.yml", () => {
  const { jobs } = workflow("environment-validation");

  it("valida que el entorno esté declarado antes de entrar en él", () => {
    expect(jobs.resolve.environment).toBeUndefined();
    expect(jobs.resolve.steps[1]).toMatchObject({ uses: action("check-variables"), with: { mode: "plan", environment: "${{ inputs.environment }}" } });
    expect(jobs.environment.needs).toBe("resolve");
  });

  it("entra en el entorno sin registrar un despliegue", () => {
    expect(jobs.environment.environment).toEqual({ name: "${{ inputs.environment }}", deployment: false });
  });
});

describe("variables-scan.yml", () => {
  it("solo comprueba si la capacidad está activa", () => {
    const steps: Step[] = workflow("variables-scan").jobs.variables.steps;
    expect(steps.find((step) => step.id === "plan")!.if).toBe("steps.enabled.outputs.run == 'true'");
  });
});

describe("config-validation.yml", () => {
  const { on, permissions, jobs } = workflow("config-validation");

  it("expone validate-config con sus inputs y outputs", () => {
    expect(permissions).toEqual({ contents: "read" });
    expect(jobs.validate.steps).toEqual([
      {
        id: "config",
        uses: action("validate-config"),
        with: Object.fromEntries(Object.keys(on.workflow_call.inputs).map((input) => [input, `\${{ inputs.${input} }}`])),
      },
    ]);
    expect(Object.keys(on.workflow_call.outputs)).toEqual(["config", "matrix"]);
  });

  it("el contrato documenta exactamente sus inputs, outputs y jobs", () => {
    expect(contractRows("config-validation", "Inputs")).toEqual(Object.keys(on.workflow_call.inputs).sort());
    expect(contractRows("config-validation", "Outputs")).toEqual(Object.keys(on.workflow_call.outputs).sort());
    expect(contractRows("config-validation", "Jobs")).toEqual(Object.keys(jobs).sort());
  });
});
