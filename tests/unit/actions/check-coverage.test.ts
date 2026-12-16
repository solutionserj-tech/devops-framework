import { describe, expect, it } from "vitest";
import { project, runStep } from "./helpers";

const REPORT = "coverage/coverage-summary.json";
const report = (pct: unknown) => ({ [REPORT]: JSON.stringify({ total: { lines: { pct } } }) });

const check = (files: Record<string, string | null>, threshold = "80") =>
  runStep("check-coverage", "Comprobar el umbral de coverage", project(files), { THRESHOLD: threshold });

describe("check-coverage", () => {
  it.each([85.5, 80])("pasa con %s % y umbral 80", (pct) => {
    const run = check(report(pct));
    expect(run.status).toBe(0);
    expect(run.summary).toContain(`✅ Coverage de líneas: ${pct} % · umbral 80 %`);
  });

  it("falla por debajo del umbral, con el porcentaje escapado en la anotación", () => {
    const run = check(report(79.99));
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("::error title=Coverage::Coverage de líneas: 79.99 %25 · umbral 80 %25");
    expect(run.summary).toContain("❌");
  });

  describe("reporte de coverage.py", () => {
    const python = (covered_lines: number, num_statements: number) => ({
      "coverage/coverage.json": JSON.stringify({ totals: { covered_lines, num_statements, percent_covered: 10 } }),
    });

    it("calcula el porcentaje de líneas, no el combinado con ramas", () => {
      expect(check(python(17, 20)).stdout).toContain("Coverage de líneas: 85 %");
    });

    it("no redondea hacia arriba hasta el umbral", () => {
      const run = check(python(79_996, 100_000));
      expect(run.status).toBe(1);
      expect(run.stdout).toContain("79.99 %25");
    });

    it("falla si no hay código medido", () => {
      expect(check(python(0, 0)).stdout).toContain("No se encontró la cobertura");
    });
  });

  it.each([
    ["no hay reporte", { [REPORT]: null }],
    ["no es JSON", { [REPORT]: "{" }],
    ["no hay líneas medidas", report("Unknown")],
  ])("falla si %s", (_case, files) => {
    const run = check(files);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(REPORT);
  });

  it("falla si el umbral no es un número", () => {
    expect(check(report(100), "").status).toBe(1);
  });
});
