/**
 * Plan del análisis de SonarQube (SDF-56, ADR 0017): Cloud y Server con la misma lógica.
 */
import { describe, expect, it } from "vitest";
import { CLOUD_URL, plan, projectKey, type PlanInput } from "../../../scripts/src/sonarqube/plan";

function input(overrides: Partial<PlanInput> = {}, files: string[] = ["coverage/lcov.info"]): PlanInput {
  return {
    sonarqube: { enabled: true, edition: "cloud", organization: "acme" },
    language: "node",
    structure: "single",
    unit: { name: "orders-api", path: "." },
    event: "push",
    ref: "refs/heads/main",
    defaultBranch: "main",
    repository: "acme/orders-api",
    hostUrl: "",
    exists: (file) => files.includes(file),
    glob: (pattern) => files.filter((file) => new RegExp(`^[^/]+/${pattern.slice(2)}$`).test(file)),
    ...overrides,
  };
}

const scan = (result: ReturnType<typeof plan>) => {
  if (result.action !== "scan") throw new Error(`se esperaba scan y es ${result.action}`);
  return result;
};
const arg = (args: string[], name: string) => args.find((a) => a.startsWith(`-Dsonar.${name}=`))?.split("=").slice(1).join("=");

describe("cuándo se analiza", () => {
  it("con sonarqube.enabled desactivado, no", () => {
    expect(plan(input({ sonarqube: { enabled: false } }))).toMatchObject({ action: "skip" });
  });

  it.each(["cloud", "developer", "enterprise", "datacenter"] as const)("%s analiza PR y cualquier rama", (edition) => {
    const sonarqube = { enabled: true, edition, organization: "acme" };
    for (const [event, ref] of [["pull_request", "refs/pull/7/merge"], ["push", "refs/heads/feature/x"], ["push", "refs/heads/main"]]) {
      expect(plan(input({ sonarqube, event, ref, hostUrl: "https://sonar.example.com" })).action).toBe("scan");
    }
  });

  it("Community Build solo analiza la rama principal", () => {
    const sonarqube = { enabled: true, edition: "community" as const };
    const base = { sonarqube, hostUrl: "https://sonar.example.com", defaultBranch: "trunk" };
    expect(plan(input({ ...base, ref: "refs/heads/trunk" })).action).toBe("scan");
    for (const [event, ref] of [["pull_request", "refs/pull/7/merge"], ["push", "refs/heads/main"], ["pull_request_target", "refs/heads/trunk"]]) {
      const result = plan(input({ ...base, event, ref }));
      expect(result).toMatchObject({ action: "skip" });
      expect(result.action === "skip" && result.reason).toContain("Community Build solo analiza la rama principal (trunk)");
    }
  });
});

describe("servidor", () => {
  it("Cloud usa sonarcloud.io si no hay SONAR_HOST_URL", () => {
    expect(scan(plan(input())).hostUrl).toBe(CLOUD_URL);
  });

  it("SONAR_HOST_URL tiene prioridad (p. ej. la región de EE. UU. de Cloud)", () => {
    expect(scan(plan(input({ hostUrl: " https://sonarqube.us \n" }))).hostUrl).toBe("https://sonarqube.us");
  });

  it("Server sin SONAR_HOST_URL es un error que explica cómo corregirlo", () => {
    const result = plan(input({ sonarqube: { enabled: true, edition: "developer" } }));
    expect(result).toMatchObject({ action: "error", hint: expect.stringContaining("SONAR_HOST_URL") });
  });
});

describe("propiedades", () => {
  it("Cloud pasa la organización; Server no", () => {
    expect(arg(scan(plan(input())).args, "organization")).toBe("acme");
    const server = scan(plan(input({ sonarqube: { enabled: true, edition: "developer" }, hostUrl: "https://s" })));
    expect(arg(server.args, "organization")).toBeUndefined();
  });

  it("siempre espera el quality gate", () => {
    expect(scan(plan(input())).args).toContain("-Dsonar.qualitygate.wait=true");
  });

  it("clave por defecto <owner>_<repo>, o la configurada", () => {
    expect(scan(plan(input())).projectKey).toBe("acme_orders-api");
    const sonarqube = { enabled: true, edition: "cloud" as const, organization: "acme", "project-key": "orders" };
    expect(scan(plan(input({ sonarqube }))).projectKey).toBe("orders");
  });

  it("en un monorepo, un proyecto por paquete", () => {
    const unit = { name: "packages/api", path: "packages/api" };
    expect(projectKey({ sonarqube: {}, repository: "acme/mono", structure: "monorepo", unit })).toBe("acme_mono_packages_api");
  });

  it("separa fuentes y pruebas, y excluye dependencias e informes", () => {
    const { args } = scan(plan(input()));
    expect(arg(args, "test.inclusions")).toContain("**/*.test.*");
    expect(arg(args, "exclusions")).toContain("node_modules/**");
    expect(arg(args, "exclusions")).toContain("**/*.test.*");
  });

  it("con sonar-project.properties, el proyecto decide fuentes y cobertura", () => {
    const { args } = scan(plan(input({}, ["sonar-project.properties", "coverage/lcov.info"])));
    expect(args).toEqual(["-Dsonar.projectKey=acme_orders-api", "-Dsonar.organization=acme", "-Dsonar.qualitygate.wait=true"]);
  });

  it("ningún valor lleva espacios (el scanner recibe los argumentos separados por espacios)", () => {
    for (const language of ["node", "python", "java"]) {
      const files = ["coverage/lcov.info", "coverage/coverage.xml", "target/classes", "api/target/site/jacoco/jacoco.xml"];
      for (const a of scan(plan(input({ language }, files))).args) expect(a).not.toMatch(/\s/);
    }
  });
});

describe("cobertura", () => {
  it("Node: coverage/lcov.info", () => {
    expect(arg(scan(plan(input())).args, "javascript.lcov.reportPaths")).toBe("coverage/lcov.info");
  });

  it("Node sin lcov: avisa y analiza igual", () => {
    const result = scan(plan(input({}, [])));
    expect(arg(result.args, "javascript.lcov.reportPaths")).toBeUndefined();
    expect(result.warnings[0]).toContain("lcov");
  });

  it("Python: coverage/coverage.xml", () => {
    expect(arg(scan(plan(input({ language: "python" }, ["coverage/coverage.xml"]))).args, "python.coverage.reportPaths")).toBe(
      "coverage/coverage.xml",
    );
  });

  it("Java: los jacoco.xml y las clases de cada módulo", () => {
    const files = ["target/classes", "api/target/classes", "api/target/site/jacoco/jacoco.xml", "core/target/site/jacoco/jacoco.xml"];
    const { args } = scan(plan(input({ language: "java" }, files)));
    expect(arg(args, "java.binaries")).toBe("target/classes,api/target/classes");
    expect(arg(args, "coverage.jacoco.xmlReportPaths")).toBe("api/target/site/jacoco/jacoco.xml,core/target/site/jacoco/jacoco.xml");
  });
});
