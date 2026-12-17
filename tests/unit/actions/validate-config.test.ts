/**
 * Composite Action validate-config (SDF-24, ADR 0003).
 *
 * Ejecuta el script bash del step `resolve` tal como lo haría el runner:
 * ACTION_PATH apunta a .github/actions/validate-config y la raíz del framework
 * se deduce de ella; el caller es un directorio temporal sin el framework.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { MINIMAL, repoRoot } from "../resolver/helpers";

const actionDir = path.join(repoRoot, ".github", "actions", "validate-config");
const action = parse(readFileSync(path.join(actionDir, "action.yml"), "utf8"));
const resolveStep = action.runs.steps.find((s: { id?: string }) => s.id === "resolve");

const posix = (p: string) => p.split(path.sep).join("/");

interface Run {
  status: number | null;
  outputs: Record<string, string>;
  stdout: string;
  stderr: string;
}

function runAction(config: string | null, inputs: Record<string, string> = {}, github: Record<string, string> = {}): Run {
  const workspace = mkdtempSync(path.join(tmpdir(), "caller-"));
  if (config !== null) {
    mkdirSync(path.join(workspace, ".devops"));
    writeFileSync(path.join(workspace, ".devops", "config.yml"), config);
  }
  const outputFile = path.join(workspace, "github_output");
  writeFileSync(outputFile, "");
  const scriptFile = path.join(workspace, "step.sh");
  writeFileSync(scriptFile, resolveStep.run);

  // Mismos valores por defecto que declara action.yml.
  const input = (name: string) => inputs[name] ?? action.inputs[name].default;
  const res = spawnSync("bash", [posix(scriptFile)], {
    cwd: workspace,
    encoding: "utf8",
    env: {
      ...process.env,
      GITHUB_WORKSPACE: workspace,
      GITHUB_OUTPUT: outputFile,
      GITHUB_STEP_SUMMARY: path.join(workspace, "summary.md"),
      ACTION_PATH: posix(actionDir),
      CONFIG_FILE: input("config-file"),
      WORKING_DIRECTORY: input("working-directory"),
      INPUT_RUNTIME: input("runtime"),
      INPUT_RUNTIME_VERSION: input("runtime-version"),
      INPUT_PACKAGE_MANAGER: input("package-manager"),
      INPUT_PACKAGE_MANAGER_VERSION: input("package-manager-version"),
      INPUT_SAST_ENABLED: input("sast-enabled"),
      INPUT_SCA_ENABLED: input("sca-enabled"),
      INPUT_SECRETS_ENABLED: input("secrets-enabled"),
      INPUT_CONTAINER_SCAN_ENABLED: input("container-scan-enabled"),
      INPUT_IAC_SCAN_ENABLED: input("iac-scan-enabled"),
      GITHUB_EVENT_NAME: "push",
      GITHUB_REF_TYPE: "branch",
      GITHUB_REF_NAME: "main",
      ...github,
    },
  });
  const outputs: Record<string, string> = {};
  for (const line of readFileSync(outputFile, "utf8").split("\n")) {
    const eq = line.indexOf("=");
    if (eq > 0) outputs[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return { status: res.status, outputs, stdout: res.stdout, stderr: res.stderr };
}

describe("action.yml", () => {
  it("expone los outputs config, matrix e intent desde el step resolve", () => {
    expect(Object.keys(action.outputs)).toEqual(["config", "matrix", "intent"]);
    for (const [name, { value }] of Object.entries(action.outputs) as [string, { value: string }][]) {
      expect(value).toBe(`\${{ steps.resolve.outputs.${name} }}`);
    }
  });

  it("acepta los inputs del ejemplo §6.1", () => {
    for (const name of ["config-file", "runtime", "package-manager"]) expect(action.inputs).toHaveProperty(name);
  });

  it("solo referencia inputs declarados", () => {
    const text = readFileSync(path.join(actionDir, "action.yml"), "utf8");
    for (const [, name] of text.matchAll(/inputs\.([a-z-]+)/g)) expect(action.inputs).toHaveProperty(name!);
  });

  it("fija las acciones de terceros por SHA completo", () => {
    for (const step of action.runs.steps) {
      if (step.uses && !step.uses.startsWith("./")) expect(step.uses).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  it("no interpola expresiones dentro del script (inyección)", () => {
    expect(resolveStep.run).not.toContain("${{");
  });
});

describe("step resolve", () => {
  it("resuelve la configuración del caller con los configs del framework (ADR 0003)", () => {
    const r = runAction(MINIMAL);
    expect(r.status, r.stderr).toBe(0);
    const config = JSON.parse(r.outputs.config!);
    expect(config.project).toMatchObject({ name: "node-api", type: "backend", structure: "single" });
    expect(config.ci.tests.coverage.threshold).toBe(80); // viene de configs/defaults
    expect(JSON.parse(r.outputs.matrix!)).toEqual([{ name: "node-api", path: "." }]);
  });

  it("aplica los inputs informados y omite los vacíos", () => {
    const r = runAction(MINIMAL, { runtime: "node", "package-manager": "pnpm", "runtime-version": "" });
    expect(r.status, r.stderr).toBe(0);
    const config = JSON.parse(r.outputs.config!);
    expect(config.runtime).toEqual({ language: "node" });
    expect(config.packageManager).toEqual({ name: "pnpm" });
  });

  it("devuelve la intención según la estrategia de ramas", () => {
    expect(runAction(MINIMAL).outputs.intent).toBe("production-release");
    expect(runAction(MINIMAL, {}, { GITHUB_EVENT_NAME: "pull_request", GITHUB_BASE_REF: "main" }).outputs.intent).toBe("validate");
    const custom = `${MINIMAL}branching: { strategy: custom, rules: [{ branch: prod, intent: ship }] }\n`;
    expect(runAction(custom, {}, { GITHUB_REF_NAME: "prod" }).outputs.intent).toBe("ship");
    expect(runAction(custom).outputs.intent).toBe("");
  });

  it("falla con anotaciones si la configuración es inválida", () => {
    const r = runAction(MINIMAL + "ci:\n  test: {}\n");
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^::error file=\.devops\/config\.yml,line=\d+/m);
    expect(r.outputs).toEqual({});
  });

  it("falla si falta el archivo de configuración", () => {
    const r = runAction(null);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("No se encontró el archivo de configuración .devops/config.yml");
  });

  it("working-directory prefija las rutas de la matrix", () => {
    const r = runAction(MINIMAL, { "working-directory": "services/api/" });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.outputs.matrix!)).toEqual([{ name: "node-api", path: "services/api" }]);
  });

  it("rechaza un working-directory fuera del repositorio", () => {
    const r = runAction(MINIMAL, { "working-directory": "../otro" });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("debe ser una ruta dentro del repositorio");
  });

  it("respeta config-file", () => {
    const r = runAction(MINIMAL, { "config-file": "otra/ruta.yml" });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("otra/ruta.yml");
  });
});
