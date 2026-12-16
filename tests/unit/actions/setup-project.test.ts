/** Paso `plan` de setup-project (ADR 0011). La instalación real se prueba en self-test.yml. */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { project, runStep } from "./helpers";

const STEP = "Comprobar el proyecto y elegir versiones";

type Stack = "node/pnpm" | "node/npm" | "python/pip" | "python/uv" | "java/maven";

const plan = (stack: Stack, files: Record<string, string | null> = {}, env: Record<string, string> = {}) =>
  runStep("setup-project", STEP, project(files, stack.replace("/", "-")), {
    STACK: stack,
    CONFIG_RUNTIME: "",
    CONFIG_MANAGER: "",
    STRUCTURE: "single",
    GITHUB_WORKSPACE: "/",
    ...env,
  });

describe.each([
  { manager: "pnpm", lockfile: "pnpm-lock.yaml", pinned: "10.12.1", fallback: "10", other: "npm@11.0.0" },
  { manager: "npm", lockfile: "package-lock.json", pinned: "10.9.2", fallback: "", other: "pnpm@9.0.0" },
] as const)("node/$manager", ({ manager, lockfile, pinned, fallback, other }) => {
  it("usa las versiones del proyecto si la configuración no las fija", () => {
    const { root, ...outputs } = plan(`node/${manager}`).outputs;
    expect(outputs).toEqual({
      runtime: "node",
      "runtime-version": "22.11.0",
      manager,
      "manager-version": pinned,
      lockfile: `${root}/${lockfile}`,
      run: `${manager} run`,
    });
  });

  it("la configuración gana a los archivos del proyecto", () => {
    const run = plan(`node/${manager}`, {}, { CONFIG_RUNTIME: "24", CONFIG_MANAGER: "9" });
    expect(run.outputs).toMatchObject({ "runtime-version": "24", "manager-version": "9" });
  });

  it("sin versiones en el proyecto usa las de por defecto", () => {
    const run = plan(`node/${manager}`, { ".nvmrc": null, "package.json": "{}" });
    expect(run.outputs).toMatchObject({ "runtime-version": "22", "manager-version": fallback });
  });

  it.each([
    ["descarta el hash de Corepack", `${manager}@9.1.0+sha512.abc`, "9.1.0"],
    ["ignora otro gestor", other, fallback],
  ])("%s", (_case, packageManager, expected) => {
    const run = plan(`node/${manager}`, { "package.json": JSON.stringify({ type: "module", packageManager }) });
    expect(run.outputs["manager-version"]).toBe(expected);
  });

  it("falla si falta el lockfile", () => {
    const run = plan(`node/${manager}`, { [lockfile]: null });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(`Falta ${lockfile}`);
    expect(run.stdout).toContain(`Ejecuta ${manager} install`);
  });
});

describe.each([
  { manager: "pip", fallback: "3.13", lockfile: "" },
  { manager: "uv", fallback: "", lockfile: "uv.lock" },
] as const)("python/$manager", ({ manager, fallback, lockfile }) => {
  it("usa la versión de .python-version y el script de controles", () => {
    const { run, root, ...outputs } = plan(`python/${manager}`).outputs;
    expect(outputs).toEqual({
      runtime: "python",
      "runtime-version": "3.12",
      manager,
      "manager-version": "",
      lockfile: lockfile && `${root}/${lockfile}`,
    });
    expect(run).toMatch(new RegExp(`^bash '.*/setup-project/python\\.sh' ${manager}$`));
  });

  it("la configuración gana a los archivos del proyecto", () => {
    const run = plan(`python/${manager}`, {}, { CONFIG_RUNTIME: "3.14", CONFIG_MANAGER: "1.2.3" });
    expect(run.outputs).toMatchObject({ "runtime-version": "3.14", "manager-version": "1.2.3" });
  });

  it("sin .python-version usa la versión por defecto", () => {
    expect(plan(`python/${manager}`, { ".python-version": null }).outputs["runtime-version"]).toBe(fallback);
  });

  it("ignora los comentarios de .python-version", () => {
    const run = plan(`python/${manager}`, { ".python-version": "# la de producción\n3.11.2\n" });
    expect(run.outputs["runtime-version"]).toBe("3.11.2");
  });
});

it.each([
  ["sin .nvmrc", null],
  [".nvmrc vacío", "\n"],
])("%s lee .node-version", (_case, nvmrc) => {
  expect(plan("node/pnpm", { ".nvmrc": nvmrc, ".node-version": "20.1.0\r\n" }).outputs["runtime-version"]).toBe("20.1.0");
});

it("un .nvmrc sin salto de línea final no se mezcla con .node-version", () => {
  const run = plan("node/pnpm", { ".nvmrc": "24", ".node-version": "20\n" });
  expect(run.outputs["runtime-version"]).toBe("24");
});

describe("proyectos que no se pueden preparar", () => {
  it.each([
    ["combinación sin soporte", {}, { STACK: "ruby/bundler" }, /no soporta "ruby\/bundler".*disponible: node\/pnpm, node\/npm, python\/pip, python\/uv, java\/maven/],
    ["runtime sin definir", {}, { STACK: "/pnpm" }, /runtime\.language/],
    ["falta package.json", { "package.json": null }, {}, /Falta package\.json/],
  ])("%s", (_case, files, env, message) => {
    const run = plan("node/pnpm", files, env);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^::error title=setup-project::/);
    expect(run.stdout).toMatch(message);
    expect(run.outputs).toEqual({});
  });
});

describe("java/maven", () => {
  it("usa la versión de .java-version y el script de controles", () => {
    const { run, root, ...outputs } = plan("java/maven").outputs;
    expect(root).not.toBe("");
    expect(outputs).toEqual({ runtime: "java", "runtime-version": "21", manager: "maven", "manager-version": "", lockfile: "" });
    expect(run).toMatch(/^bash '.*\/setup-project\/maven\.sh'$/);
  });

  it("la configuración gana a .java-version", () => {
    expect(plan("java/maven", {}, { CONFIG_RUNTIME: "25" }).outputs["runtime-version"]).toBe("25");
  });

  it("rechaza packageManager.version en lugar de ignorarlo", () => {
    const run = plan("java/maven", {}, { CONFIG_MANAGER: "3.9.9" });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("mvn wrapper:wrapper -Dmaven=3.9.9");
  });

  it("falla sin pom.xml", () => {
    expect(plan("java/maven", { "pom.xml": null }).stdout).toContain("Falta pom.xml");
  });
});

describe("archivos obligatorios en Python", () => {
  it.each([
    ["python/pip", "requirements-dev.txt", /Falta requirements\.txt o requirements-dev\.txt/],
    ["python/uv", "uv.lock", /Falta uv\.lock.*Ejecuta uv lock/],
    ["python/uv", "pyproject.toml", /Falta pyproject\.toml/],
  ] as const)("%s sin %s", (stack, file, message) => {
    const run = plan(stack, { [file]: null });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(message);
  });

  it("a pip le basta con requirements.txt", () => {
    expect(plan("python/pip", { "requirements-dev.txt": null, "requirements.txt": "" }).status).toBe(0);
  });
});

describe("paquete de un monorepo", () => {
  const planPackage = (files: Record<string, string | null> = {}, env: Record<string, string> = {}) => {
    const workspace = project(files, "pnpm-workspace");
    return runStep("setup-project", STEP, path.join(workspace, "packages", "api"), {
      STACK: "node/pnpm",
      CONFIG_RUNTIME: "",
      CONFIG_MANAGER: "",
      STRUCTURE: "monorepo",
      GITHUB_WORKSPACE: workspace,
      ...env,
    });
  };

  it("usa el lockfile y las versiones de la raíz del workspace", () => {
    const { outputs } = planPackage();
    expect(outputs).toMatchObject({ "runtime-version": "22.11.0", "manager-version": "10.12.1" });
    expect(outputs.root).not.toMatch(/packages/);
    expect(outputs.lockfile).toBe(`${outputs.root}/pnpm-lock.yaml`);
  });

  it("lo que fija el paquete gana a la raíz", () => {
    const { outputs } = planPackage({
      "packages/api/.nvmrc": "24",
      "packages/api/package.json": '{ "packageManager": "pnpm@9.0.0" }',
      "packages/api/pnpm-lock.yaml": "",
    });
    expect(outputs).toMatchObject({ "runtime-version": "24", "manager-version": "9.0.0" });
    expect(outputs.root).toMatch(/packages\/api$/);
  });

  it.each([
    ["no sale del repositorio", { "pnpm-lock.yaml": null }, {}],
    ["no busca hacia arriba en un proyecto que no es monorepo", {}, { STRUCTURE: "single" }],
  ])("%s", (_case, files, env) => {
    const run = planPackage(files, env);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^::error.*Falta pnpm-lock\.yaml/);
  });
});
