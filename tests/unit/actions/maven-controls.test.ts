/** Comandos de maven.sh (ADR 0013), con un Maven Wrapper falso que imprime sus argumentos. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../resolver/helpers";
import { project } from "./helpers";

const script = path.join(repoRoot, ".github", "actions", "setup-project", "maven.sh").split(path.sep).join("/");
const UNIT = "target/surefire-reports/TEST-a.xml";
const INTEGRATION = "target/failsafe-reports/TEST-a.xml";

/** `files` son los reportes que habría generado Maven. */
const control = (name: string, files: Record<string, string> = {}, wrapper = 'echo "mvn $*"') => {
  const cwd = project({ mvnw: `${wrapper}\n`, ...files }, "java-maven");
  const { status, stdout } = spawnSync("bash", [script, name], { cwd, encoding: "utf8" });
  const summary = path.join(cwd, "coverage", "coverage-summary.json");
  const readCoverage = () => JSON.parse(readFileSync(summary, "utf8")).total.lines.pct;
  return { status, stdout, coverage: existsSync(summary) && status === 0 ? readCoverage() : undefined };
};

const csv = (missed: number, covered: number) =>
  [
    "GROUP,PACKAGE,CLASS,INSTRUCTION_MISSED,INSTRUCTION_COVERED,BRANCH_MISSED,BRANCH_COVERED,LINE_MISSED,LINE_COVERED,COMPLEXITY_MISSED,COMPLEXITY_COVERED,METHOD_MISSED,METHOD_COVERED",
    `"Mi app, S.A.",fixture,Greeting,1,2,3,4,${missed},${covered},5,6,7,8`,
    "",
  ].join("\n");

it.each([
  ["lint", "checkstyle:check", {}],
  ["build", "package -DskipTests", {}],
  ["test:unit", "test", { [UNIT]: "" }],
  ["test:integration", "verify", { [INTEGRATION]: "" }],
  ["test:e2e", "verify -Pe2e", {}],
])("%s ejecuta mvn %s", (name, args, files) => {
  const run = control(name, files);
  expect(run.status).toBe(0);
  expect(run.stdout).toContain(`mvn --batch-mode --no-transfer-progress ${args}\n`);
});

describe("controles que no prueban nada", () => {
  it.each([
    ["test:unit", { [INTEGRATION]: "" }, /ninguna prueba unitaria/],
    ["test:integration", { [UNIT]: "" }, /ninguna prueba de integración/],
    ["coverage", {}, /JaCoCo no generó cobertura/],
    ["deploy", {}, /Control desconocido: deploy/],
  ])("%s falla", (name, files, message) => {
    const run = control(name, files);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(message);
  });

  it("test:e2e falla si no existe el perfil", () => {
    const run = control("test:e2e", {}, `echo '[WARNING] The requested profile "e2e" could not be activated because it does not exist.'`);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("no define el perfil e2e");
  });
});

it.each(["lint", "build", "test:unit", "test:integration", "test:e2e", "coverage"])("%s falla si falla Maven", (name) => {
  const reports = { [UNIT]: "", [INTEGRATION]: "", "target/site/jacoco/jacoco.csv": csv(0, 1) };
  expect(control(name, reports, "exit 1").status).toBe(1);
});

describe("coverage", () => {
  it("suma las líneas de todos los módulos", () => {
    const run = control("coverage", {
      "a/target/site/jacoco/jacoco.csv": csv(1, 9),
      "b/target/site/jacoco/jacoco.csv": csv(19, 71),
    });
    expect(run.coverage).toBe(80);
  });

  it("no redondea hacia arriba", () => {
    expect(control("coverage", { "target/site/jacoco/jacoco.csv": csv(20_004, 79_996) }).coverage).toBe(79.99);
  });
});
