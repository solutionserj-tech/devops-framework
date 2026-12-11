import { existsSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadPackageManager, loadRuntime } from "../../../scripts/src/adapters/manifest";
import {
  checkCoverage,
  planInstall,
  planPackageManager,
  planRuntime,
  planSuite,
  type Planned,
} from "../../../scripts/src/adapters/plan";
import { repoRoot } from "../resolver/helpers";
import { ctx, NODE_PNPM, project } from "./helpers";

function ok<T>(p: Planned<T>): T {
  if (!p.ok) throw new Error("Se esperaba éxito:\n" + JSON.stringify(p.errors, null, 2));
  return p.value;
}
function errors<T>(p: Planned<T>) {
  if (p.ok) throw new Error("Se esperaba error.");
  return p.errors;
}

describe("manifiestos del repositorio", () => {
  const dirs = { runtimes: loadRuntime, "package-managers": loadPackageManager } as const;
  for (const [category, load] of Object.entries(dirs)) {
    const base = path.join(repoRoot, "adapters", category);
    for (const name of readdirSync(base).filter((n) => existsSync(path.join(base, n, "adapter.yml")))) {
      it(`${category}/${name} es válido`, () => expect(() => load(repoRoot, name)).not.toThrow());
    }
  }
});

describe("runtime", () => {
  it("la versión de la config gana al archivo de versión", () => {
    const plan = ok(planRuntime(ctx(project(), { runtime: { language: "node", version: "20" } })));
    expect(plan).toEqual({ language: "node", version: "20", versionSource: "config", setup: "setup-node" });
  });

  it("sin versión en la config usa .nvmrc", () => {
    expect(ok(planRuntime(ctx(project())))).toMatchObject({ version: "22.11.0", versionSource: ".nvmrc" });
  });

  it("sin config ni archivo usa el default del adapter", () => {
    expect(ok(planRuntime(ctx(project({ ".nvmrc": null }))))).toMatchObject({ version: "22", versionSource: "default" });
  });

  it("busca el archivo de versión en la unidad de la matrix", () => {
    const dir = project();
    const unit = path.join(dir, "scripts");
    writeFileSync(path.join(unit, ".node-version"), "20.18.0\n");
    expect(ok(planRuntime(ctx(dir, NODE_PNPM, "scripts")))).toMatchObject({
      version: "20.18.0",
      versionSource: "scripts/.node-version",
    });
  });

  it("explica que un runtime aún no tiene adapter", () => {
    const [e] = errors(planRuntime(ctx(project(), { runtime: { language: "java" } })));
    expect(e!.message).toBe("Runtime `java` todavía no tiene adapter en esta versión del framework.");
    expect(e!.hint).toContain("Adapters disponibles: node.");
  });

  it("exige runtime.language", () => {
    expect(errors(planRuntime(ctx(project(), {})))[0]!.path).toBe("runtime.language");
  });

  it("rechaza versiones con caracteres no válidos", () => {
    const [e] = errors(planRuntime(ctx(project({ ".nvmrc": "22 && curl evil\n" }))));
    expect(e!.message).toContain("Versión de node no válida");
  });
});

describe("package manager", () => {
  it("usa el campo packageManager de package.json", () => {
    const plan = ok(planPackageManager(ctx(project())));
    expect(plan).toMatchObject({
      name: "pnpm",
      version: "10.12.1",
      versionSource: "package.json (packageManager)",
      setupCommand: "npm install --global pnpm@10.12.1",
    });
  });

  it("la versión de la config gana al campo packageManager", () => {
    const config = { ...NODE_PNPM, packageManager: { name: "pnpm", version: "9" } };
    expect(ok(planPackageManager(ctx(project(), config))).version).toBe("9");
  });

  it("ignora un packageManager de otro gestor y usa el default", () => {
    const dir = project({ "package.json": JSON.stringify({ packageManager: "yarn@4.0.0" }) });
    expect(ok(planPackageManager(ctx(dir)))).toMatchObject({ version: "10", versionSource: "default" });
  });

  it("rechaza versiones que inyectarían comandos", () => {
    const config = { ...NODE_PNPM, packageManager: { name: "pnpm", version: "10; rm -rf /" } };
    expect(errors(planPackageManager(ctx(project(), config)))[0]!.path).toBe("packageManager.version");
  });

  it("la clave de caché depende del SO, la versión y el lockfile", () => {
    const a = ok(planPackageManager(ctx(project()), "Linux")).cache!;
    expect(a.key).toMatch(/^devops-Linux-pnpm-10\.12\.1-[0-9a-f]{32}$/);
    expect(a.restoreKey).toBe("devops-Linux-pnpm-10.12.1-");
    expect(a.pathCommand).toBe("pnpm store path --silent");
    const b = ok(planPackageManager(ctx(project({ "pnpm-lock.yaml": "lockfileVersion: '9.0'\n# cambio\n" })), "Linux")).cache!;
    expect(b.key).not.toBe(a.key);
  });

  it("sin lockfile no hay caché", () => {
    expect(ok(planPackageManager(ctx(project({ "pnpm-lock.yaml": null })))).cache).toBeUndefined();
  });

  it("rechaza un gestor de otro runtime", () => {
    const config = { runtime: { language: "python" }, packageManager: { name: "pnpm" } };
    expect(errors(planPackageManager(ctx(project(), config)))[0]!.message).toBe(
      "`pnpm` es un gestor de paquetes de node y el runtime es `python`.",
    );
  });
});

describe("install", () => {
  it("instala con el lockfile congelado", () => {
    const dir = project();
    expect(ok(planInstall(ctx(dir)))).toEqual({ command: "pnpm install --frozen-lockfile", cwd: dir });
  });

  it("sin lockfile explica cómo generarlo", () => {
    const [e] = errors(planInstall(ctx(project({ "pnpm-lock.yaml": null }))));
    expect(e!.message).toContain("Falta `pnpm-lock.yaml`");
    expect(e!.hint).toBe("Ejecuta `pnpm install` en local y sube `pnpm-lock.yaml` al repositorio.");
  });

  it("detecta un directorio de la matrix inexistente", () => {
    expect(errors(planInstall(ctx(project(), NODE_PNPM, "packages/api")))[0]!.message).toBe(
      "No existe el directorio `packages/api` en el repositorio.",
    );
  });

  it("detecta que falta package.json", () => {
    expect(errors(planInstall(ctx(project({ "package.json": null }))))[0]!.message).toContain(
      "No se encontró `package.json`",
    );
  });
});

describe("suites", () => {
  it("traduce cada suite al script del adapter", () => {
    const dir = project();
    expect(ok(planSuite(ctx(dir), "unit")).command).toBe("pnpm run test:unit");
    expect(ok(planSuite(ctx(dir), "lint")).command).toBe("pnpm run lint");
    expect(ok(planSuite(ctx(dir), "build")).command).toBe("pnpm run build");
  });

  it("un script ausente indica qué añadir o qué flag desactivar", () => {
    const [e] = errors(planSuite(ctx(project()), "integration"));
    expect(e).toMatchObject({
      path: "ci.tests.integration",
      message: "`package.json` no define el script `test:integration`, que el framework ejecuta para `ci.tests.integration`.",
      hint: "Añade el script `test:integration` a package.json o desactiva `ci.tests.integration` en .devops/config.yml.",
    });
  });
});

describe("coverage", () => {
  it("lee el porcentaje del reporte json-summary", () => {
    const dir = project({ "coverage/coverage-summary.json": JSON.stringify({ total: { lines: { pct: 72.5 } } }) });
    expect(ok(checkCoverage(ctx(dir)))).toEqual({
      metric: "lines",
      pct: 72.5,
      threshold: 80,
      report: "coverage/coverage-summary.json",
    });
  });

  it("sin reporte explica cómo generarlo", () => {
    const [e] = errors(checkCoverage(ctx(project())));
    expect(e!.message).toContain("No se encontró el reporte de coverage `coverage/coverage-summary.json`");
    expect(e!.hint).toContain("--coverageReporters=json-summary");
  });
});
