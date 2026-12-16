/**
 * Estructura y contrato del reusable ci.yml (SDF-27).
 * actionlint se encarga de la sintaxis en SDF-28; aquí se comprueba el diseño.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const ciText = readFileSync(path.join(repoRoot, ".github", "workflows", "ci.yml"), "utf8");
const ci = parse(ciText);
const call = ci.on.workflow_call;
const contract = readFileSync(path.join(repoRoot, "docs", "contracts", "ci.md"), "utf8");

/** Cada control: su flag en la configuración y el script del proyecto que ejecuta. */
const CONTROL_JOBS = {
  lint: { flag: "ci.lint", script: "lint" },
  build: { flag: "ci.build", script: "build" },
  "test-unit": { flag: "ci.tests.unit", script: "test:unit" },
  "test-integration": { flag: "ci.tests.integration", script: "test:integration" },
  "test-e2e": { flag: "ci.tests.e2e", script: "test:e2e" },
  coverage: { flag: "ci.tests.coverage", script: "coverage" },
} as const;

const UNIT_PATH = "${{ matrix.unit.path }}";
const action = (name: string) => `solutionserj-tech/devops-framework/.github/actions/${name}@${frameworkRef}`;

describe("ci.yml", () => {
  it("es solo un workflow reutilizable", () => {
    expect(Object.keys(ci.on)).toEqual(["workflow_call"]);
  });

  it("acepta los inputs del ejemplo §6.1, todos opcionales", () => {
    for (const name of ["config-file", "runtime", "package-manager"]) expect(call.inputs).toHaveProperty(name);
    for (const input of Object.values(call.inputs) as { required: boolean; type: string }[]) {
      expect(input.required).toBe(false);
      expect(input.type).toBe("string");
    }
  });

  it("los inputs de precedencia distinguen 'no informado' (default vacío)", () => {
    for (const name of ["runtime", "runtime-version", "package-manager", "package-manager-version"]) {
      expect(call.inputs[name].default).toBe("");
    }
  });

  it("pasa todos sus inputs a validate-config", () => {
    const step = ci.jobs.resolve.steps.find((s: { id?: string }) => s.id === "config");
    expect(step.uses.endsWith(`/validate-config@${frameworkRef}`)).toBe(true);
    for (const name of Object.keys(call.inputs)) expect(step.with[name]).toBe(`\${{ inputs.${name} }}`);
  });

  it("parte de permisos mínimos", () => {
    expect(ci.permissions).toEqual({ contents: "read" });
    for (const job of Object.values(ci.jobs) as { permissions?: unknown }[]) expect(job.permissions).toBeUndefined();
  });

  it("tiene exactamente los jobs del plan", () => {
    expect(Object.keys(ci.jobs).sort()).toEqual(["resolve", ...Object.keys(CONTROL_JOBS)].sort());
  });

  describe.each(Object.entries(CONTROL_JOBS))("%s", (name, { flag, script }) => {
    const job = ci.jobs[name];

    it("depende de resolve y se activa con su flag", () => {
      expect(job.needs).toBe("resolve");
      expect(job.if).toBe(
        `needs.resolve.outputs.enabled == 'true' && fromJSON(needs.resolve.outputs.config).${flag}.enabled`,
      );
    });

    it("recorre la matrix de unidades sin cortar las demás", () => {
      expect(job.strategy).toEqual({
        "fail-fast": false,
        matrix: { unit: "${{ fromJSON(needs.resolve.outputs.matrix) }}" },
      });
      expect(job.name).toBe(`${name} (\${{ matrix.unit.name }})`);
      expect(job["timeout-minutes"]).toBeGreaterThan(0);
    });

    it("prepara el proyecto y ejecuta su script en la unidad", () => {
      const [checkout, setup, run] = job.steps;
      expect(checkout.uses).toContain("actions/checkout@");
      expect(setup).toEqual({
        id: "project",
        uses: action("setup-project"),
        with: { config: "${{ needs.resolve.outputs.config }}", "working-directory": UNIT_PATH },
      });
      expect(run).toEqual({ run: `\${{ steps.project.outputs.run }} ${script}`, "working-directory": UNIT_PATH });
    });

    it(name.startsWith("test-") ? "required: false no bloquea" : "siempre bloquea", () => {
      if (name.startsWith("test-")) {
        expect(job["continue-on-error"]).toBe(`\${{ !fromJSON(needs.resolve.outputs.config).${flag}.required }}`);
      } else {
        expect(job["continue-on-error"]).toBeUndefined();
      }
    });
  });

  it("solo coverage tiene un paso más: aplicar el umbral", () => {
    for (const name of Object.keys(CONTROL_JOBS)) expect(ci.jobs[name].steps).toHaveLength(name === "coverage" ? 4 : 3);
    expect(ci.jobs.coverage.steps[3]).toEqual({
      uses: action("check-coverage"),
      with: {
        threshold: "${{ fromJSON(needs.resolve.outputs.config).ci.tests.coverage.threshold }}",
        "working-directory": UNIT_PATH,
      },
    });
  });

  it("si CI está desactivado, resolve lo avisa y lo deja en el summary", () => {
    const step = ci.jobs.resolve.steps.find((s: { name?: string }) => s.name === "CI desactivado");
    expect(step.if).toContain("workflows.ci) == 'false'");
    expect(step.run).toContain("::notice");
    expect(step.run).toContain("$GITHUB_STEP_SUMMARY");
  });

  it("workflows.ci se compara como texto (null == false es true en las expresiones)", () => {
    expect(ci.jobs.resolve.outputs.enabled).toContain("toJSON(fromJSON(steps.config.outputs.config).workflows.ci) != 'false'");
    expect(ciText).not.toMatch(/workflows\.ci\s*[!=]=\s*false/);
  });
});

describe("docs/contracts/ci.md", () => {
  const rows = (section: string) => {
    const body = contract.split(`## ${section}`)[1]!.split("\n## ")[0]!;
    return [...body.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]);
  };

  it("documenta exactamente los inputs del workflow", () => {
    expect(rows("Inputs").sort()).toEqual(Object.keys(call.inputs).sort());
  });

  it("documenta exactamente los outputs del workflow", () => {
    expect(rows("Outputs").sort()).toEqual(Object.keys(call.outputs).sort());
  });

  it("documenta todos los jobs", () => {
    expect(rows("Jobs").sort()).toEqual(Object.keys(ci.jobs).sort());
  });

  it("documenta que no usa secrets y los permisos mínimos", () => {
    expect(call.secrets).toBeUndefined();
    expect(contract).toMatch(/## Secrets\n\nNinguno\./);
    expect(contract).toContain("contents: read");
  });
});
