/** Paso `plan` de setup-project (ADR 0011). La instalación real se prueba en self-test.yml. */
import { describe, expect, it } from "vitest";
import { project, runStep } from "./helpers";

const plan = (files: Record<string, string | null> = {}, env: Record<string, string> = {}) =>
  runStep("setup-project", "Comprobar el proyecto y elegir versiones", project(files), {
    STACK: "node/pnpm",
    CONFIG_NODE: "",
    CONFIG_PNPM: "",
    ...env,
  });

describe("versiones", () => {
  it("usa las del proyecto si la configuración no las fija", () => {
    expect(plan().outputs).toEqual({ node: "22.11.0", pnpm: "10.12.1", run: "pnpm run" });
  });

  it("la configuración gana a los archivos del proyecto", () => {
    expect(plan({}, { CONFIG_NODE: "24", CONFIG_PNPM: "9" }).outputs).toMatchObject({ node: "24", pnpm: "9" });
  });

  it("sin versiones en el proyecto usa las de por defecto", () => {
    const run = plan({ ".nvmrc": null, "package.json": "{}" });
    expect(run.outputs).toMatchObject({ node: "22", pnpm: "10" });
  });

  it.each([
    ["sin .nvmrc", null],
    [".nvmrc vacío", "\n"],
  ])("%s lee .node-version", (_case, nvmrc) => {
    expect(plan({ ".nvmrc": nvmrc, ".node-version": "20.1.0\r\n" }).outputs.node).toBe("20.1.0");
  });

  it.each([
    ["descarta el hash de Corepack", "pnpm@9.1.0+sha512.abc", "9.1.0"],
    ["ignora otro gestor", "npm@11.0.0", "10"],
  ])("%s", (_case, packageManager, expected) => {
    expect(plan({ "package.json": JSON.stringify({ type: "module", packageManager }) }).outputs.pnpm).toBe(expected);
  });
});

describe("proyectos que no se pueden preparar", () => {
  it.each([
    ["combinación sin soporte", {}, { STACK: "java/maven" }, /no soporta "java\/maven".*disponible: node\/pnpm/],
    ["runtime sin definir", {}, { STACK: "/pnpm" }, /runtime\.language/],
    ["falta package.json", { "package.json": null }, {}, /No se encontró package\.json/],
    ["falta el lockfile", { "pnpm-lock.yaml": null }, {}, /Falta pnpm-lock\.yaml/],
  ])("%s", (_case, files, env, message) => {
    const run = plan(files, env);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^::error title=setup-project::/);
    expect(run.stdout).toMatch(message);
    expect(run.outputs).toEqual({});
  });
});
