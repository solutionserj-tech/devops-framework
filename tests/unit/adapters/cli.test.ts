/**
 * Ejecuta el bundle scripts/dist/adapters.cjs como lo hacen las acciones,
 * contra el proyecto fixture y un adapter de pnpm sin red (ver offlineFramework).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../resolver/helpers";
import { NODE_PNPM, offlineFramework, project } from "./helpers";

const bundle = path.join(repoRoot, "scripts", "dist", "adapters.cjs");
const framework = offlineFramework();

function run(args: string[], opts: { workspace?: string; config?: object | null; env?: Record<string, string> } = {}) {
  const workspace = opts.workspace ?? project();
  const outputFile = path.join(workspace, "github_output");
  const summaryFile = path.join(workspace, "summary.md");
  writeFileSync(outputFile, "");
  writeFileSync(summaryFile, "");
  const env: Record<string, string | undefined> = {
    ...process.env,
    GITHUB_WORKSPACE: workspace,
    GITHUB_OUTPUT: outputFile,
    GITHUB_STEP_SUMMARY: summaryFile,
    RUNNER_OS: "Linux",
    DEVOPS_CONFIG: opts.config === null ? undefined : JSON.stringify(opts.config ?? NODE_PNPM),
    ...opts.env,
  };
  if (opts.config === null) delete env.DEVOPS_CONFIG;
  const res = spawnSync(process.execPath, [bundle, ...args, "--framework-root", framework], { encoding: "utf8", env });
  const outputs = Object.fromEntries(
    readFileSync(outputFile, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
  return { ...res, outputs, summary: readFileSync(summaryFile, "utf8") };
}

describe("adapters.cjs", () => {
  it("runtime: escribe language, version y el paso de setup", () => {
    const r = run(["runtime"]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.outputs).toEqual({ language: "node", version: "22.11.0", "version-source": ".nvmrc", setup: "setup-node" });
  });

  it("package-manager: instala y expone la caché", () => {
    const r = run(["package-manager"]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("setup pnpm@10.12.1");
    expect(r.outputs).toMatchObject({ name: "pnpm", version: "10.12.1", cache: "true", "cache-path": "/tmp/pnpm-store" });
    expect(r.outputs["cache-key"]).toMatch(/^devops-Linux-pnpm-10\.12\.1-/);
  });

  it("install: ejecuta el comando dentro de un grupo de logs", () => {
    const r = run(["install"]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/::group::install: .*\ninstall ok\n::endgroup::/);
  });

  it("test: ejecuta la suite pedida", () => {
    const r = run(["test", "--suite", "unit"]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("unit ok");
  });

  it("test: si el comando falla, sale con 1 y una anotación", () => {
    const r = run(["test", "--suite", "e2e"], { env: { E2E_EXIT: "3" } });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("::error title=Falló test%3Ae2e::`npm run --silent test:e2e` terminó con código 3.");
  });

  it("test: un script ausente falla antes de ejecutar nada", () => {
    const r = run(["test", "--suite", "integration"]);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("no define el script `test:integration`");
    expect(r.stdout).not.toContain("::group::");
  });

  it("coverage: aprueba por encima del umbral y lo deja en el summary", () => {
    const r = run(["test", "--suite", "coverage"], { env: { COVERAGE_PCT: "85" } });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.summary).toContain("✅ Coverage (lines): 85 % · umbral 80 %");
  });

  it("coverage: falla por debajo del umbral", () => {
    const r = run(["test", "--suite", "coverage"], { env: { COVERAGE_PCT: "61.3" } });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("::error title=Coverage por debajo del umbral::Coverage (lines): 61.3 %25 · umbral 80 %25.");
    expect(r.summary).toContain("❌");
  });

  it("build: ejecuta el script build", () => {
    const r = run(["build"]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("build ok");
  });

  it("sin DEVOPS_CONFIG es un error de uso (código 2)", () => {
    const r = run(["runtime"], { config: null });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("::error title=Uso incorrecto de adapters::Falta la variable DEVOPS_CONFIG");
  });

  it("rechaza una suite desconocida", () => {
    const r = run(["test", "--suite", "smoke"]);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("--suite debe ser uno de: lint, unit, integration, e2e, coverage.");
  });
});
