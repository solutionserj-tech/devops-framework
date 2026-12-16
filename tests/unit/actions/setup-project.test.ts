/** Paso `plan` de setup-project (ADR 0011). La instalación real se prueba en self-test.yml. */
import { describe, expect, it } from "vitest";
import { project, runStep } from "./helpers";

type Manager = "pnpm" | "npm";

const plan = (manager: Manager, files: Record<string, string | null> = {}, env: Record<string, string> = {}) =>
  runStep("setup-project", "Comprobar el proyecto y elegir versiones", project(files, `node-${manager}`), {
    STACK: `node/${manager}`,
    CONFIG_NODE: "",
    CONFIG_MANAGER: "",
    ...env,
  });

describe.each([
  { manager: "pnpm", lockfile: "pnpm-lock.yaml", pinned: "10.12.1", fallback: "10", other: "npm@11.0.0" },
  { manager: "npm", lockfile: "package-lock.json", pinned: "10.9.2", fallback: "", other: "pnpm@9.0.0" },
] as const)("node/$manager", ({ manager, lockfile, pinned, fallback, other }) => {
  it("usa las versiones del proyecto si la configuración no las fija", () => {
    expect(plan(manager).outputs).toEqual({
      node: "22.11.0",
      manager,
      "manager-version": pinned,
      lockfile,
      run: `${manager} run`,
    });
  });

  it("la configuración gana a los archivos del proyecto", () => {
    const run = plan(manager, {}, { CONFIG_NODE: "24", CONFIG_MANAGER: "9" });
    expect(run.outputs).toMatchObject({ node: "24", "manager-version": "9" });
  });

  it("sin versiones en el proyecto usa las de por defecto", () => {
    const run = plan(manager, { ".nvmrc": null, "package.json": "{}" });
    expect(run.outputs).toMatchObject({ node: "22", "manager-version": fallback });
  });

  it.each([
    ["descarta el hash de Corepack", `${manager}@9.1.0+sha512.abc`, "9.1.0"],
    ["ignora otro gestor", other, fallback],
  ])("%s", (_case, packageManager, expected) => {
    const run = plan(manager, { "package.json": JSON.stringify({ type: "module", packageManager }) });
    expect(run.outputs["manager-version"]).toBe(expected);
  });

  it("falla si falta el lockfile", () => {
    const run = plan(manager, { [lockfile]: null });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(`Falta ${lockfile}`);
    expect(run.stdout).toContain(`Ejecuta ${manager} install`);
  });
});

it.each([
  ["sin .nvmrc", null],
  [".nvmrc vacío", "\n"],
])("%s lee .node-version", (_case, nvmrc) => {
  expect(plan("pnpm", { ".nvmrc": nvmrc, ".node-version": "20.1.0\r\n" }).outputs.node).toBe("20.1.0");
});

describe("proyectos que no se pueden preparar", () => {
  it.each([
    ["combinación sin soporte", {}, { STACK: "ruby/bundler" }, /no soporta "ruby\/bundler".*disponible: node\/pnpm, node\/npm/],
    ["runtime sin definir", {}, { STACK: "/pnpm" }, /runtime\.language/],
    ["falta package.json", { "package.json": null }, {}, /No se encontró package\.json/],
  ])("%s", (_case, files, env, message) => {
    const run = plan("pnpm", files, env);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^::error title=setup-project::/);
    expect(run.stdout).toMatch(message);
    expect(run.outputs).toEqual({});
  });
});
