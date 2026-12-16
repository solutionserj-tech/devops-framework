/** Unidades de la matrix (SDF-43). */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { expectFail, expectOk, repoRoot, run } from "./helpers";

function repository(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "monorepo-"));
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

const PACKAGES = {
  "package.json": "{}",
  "packages/web/package.json": "{}",
  "packages/api/package.json": "{}",
  "packages/api/node_modules/dep/package.json": "{}",
  "packages/docs/README.md": "",
  "services/billing/core/requirements.txt": "",
};

const monorepo = (files: Record<string, string>, packages?: string[]) => {
  const declared = packages ? `, packages: ${JSON.stringify(packages)}` : "";
  return run(`version: "1.0"\nproject: { name: mono, type: backend, structure: monorepo${declared} }\n`, {}, repoRoot, repository(files));
};
const paths = (...args: Parameters<typeof monorepo>) => expectOk(monorepo(...args)).matrix.map((unit) => unit.path);

describe("paquetes detectados", () => {
  it.each([
    ["pnpm-workspace.yaml", { "pnpm-workspace.yaml": "packages: ['packages/*']" }],
    ["workspaces de npm", { "package.json": '{ "workspaces": ["./packages/*/"] }' }],
    ["workspaces de Yarn", { "package.json": '{ "workspaces": { "packages": ["packages/*"] } }' }],
  ])("en %s", (_case, files) => {
    expect(paths({ ...PACKAGES, ...files })).toEqual(["packages/api", "packages/web"]);
  });

  it("el nombre de la unidad es su ruta", () => {
    const { matrix } = expectOk(monorepo({ ...PACKAGES, "pnpm-workspace.yaml": "packages: ['packages/api']" }));
    expect(matrix).toEqual([{ name: "packages/api", path: "packages/api" }]);
  });

  it.each([
    ["no hay workspace", {}],
    ["el workspace está vacío", { "pnpm-workspace.yaml": "" }],
    ["el workspace no se puede leer", { "pnpm-workspace.yaml": "packages: [" }],
  ])("falla si %s", (_case, files) => {
    const { errors } = expectFail(monorepo({ ...PACKAGES, ...files }));
    expect(errors).toMatchObject([{ path: "project.structure", keyword: "packages", line: 2 }]);
  });
});

describe("project.packages", () => {
  const workspace = { ...PACKAGES, "pnpm-workspace.yaml": "packages: ['packages/*']" };

  it("gana al workspace y admite patrones, exclusiones y la raíz", () => {
    expect(paths(workspace, ["services/**"])).toEqual(["services/billing/core"]);
    expect(paths(workspace, ["packages/*", "!packages/web"])).toEqual(["packages/api"]);
    expect(paths(workspace, [".", "packages/web"])).toEqual([".", "packages/web"]);
  });

  it("falla si un patrón no coincide con ningún paquete", () => {
    const { errors } = expectFail(monorepo(workspace, ["packages/*", "packages/docs", "apps/*"]));
    expect(errors).toMatchObject([{ path: "project.packages", keyword: "packages", line: 2 }]);
    expect(errors[0]!.message).toContain("`packages/docs`, `apps/*`");
  });

  it("falla si se excluyen todos", () => {
    expect(expectFail(monorepo(workspace, ["packages/*", "!packages/**"])).errors[0]!.message).toContain("ningún paquete");
  });

  it.each(["/etc", "../otro", "packages/../../otro", "!../otro"])("rechaza %s, fuera del proyecto", (pattern) => {
    expect(expectFail(monorepo(workspace, [pattern])).errors[0]).toMatchObject({ keyword: "pattern" });
  });

  it("no se admite fuera de un monorepo", () => {
    const { errors } = expectFail(run(`version: "1.0"\nproject: { name: api, type: backend, packages: [a] }\n`));
    expect(errors[0]).toMatchObject({ path: "project.packages", hint: expect.stringContaining("structure: monorepo") });
  });
});

it("respeta el límite de 256 unidades de GitHub Actions", () => {
  const many = Object.fromEntries(Array.from({ length: 257 }, (_, i) => [`p/${i}/package.json`, "{}"]));
  expect(expectFail(monorepo(many, ["p/*"])).errors[0]!.message).toContain("257 paquetes");
});
