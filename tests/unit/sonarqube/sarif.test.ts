/**
 * SAST con SonarQube (SDF-49, ADR 0018): de las incidencias de SonarQube al SARIF de security-gate.
 */
import { describe, expect, it } from "vitest";
import { emptySarif, issueQuery, parseReportTask, severityOf, toSarif, type ReportTask, type SonarIssue } from "../../../scripts/src/sonarqube/sarif";

const task: ReportTask = { projectKey: "acme_orders", serverUrl: "https://sonar.example.com", dashboardUrl: "", ceTaskId: "AY1" };

function issue(overrides: Partial<SonarIssue> = {}): SonarIssue {
  return {
    key: "I1",
    rule: "javascript:S5547",
    component: "acme_orders:src/cipher.js",
    message: "Use a strong cipher algorithm.",
    line: 2,
    textRange: { startLine: 2, endLine: 2, startOffset: 52, endOffset: 65 },
    impacts: [{ softwareQuality: "SECURITY", severity: "HIGH" }],
    ...overrides,
  };
}

describe("report-task.txt", () => {
  it("lee la tarea del análisis que deja el scanner", () => {
    const text = "projectKey=acme_orders\nserverUrl=http://localhost:9000\nserverVersion=26.12\ndashboardUrl=http://localhost:9000/dashboard?id=acme_orders\nceTaskId=AY1\nceTaskUrl=http://localhost:9000/api/ce/task?id=AY1\n";
    expect(parseReportTask(text)).toEqual({
      projectKey: "acme_orders",
      serverUrl: "http://localhost:9000",
      dashboardUrl: "http://localhost:9000/dashboard?id=acme_orders",
      ceTaskId: "AY1",
    });
  });

  it("sin la tarea no hay resultado", () => {
    expect(parseReportTask("projectKey=acme_orders\nserverUrl=http://x\n")).toBeUndefined();
  });
});

describe("consulta de vulnerabilidades", () => {
  it("vulnerabilidades abiertas del proyecto", () => {
    const query = issueQuery(task, { status: "SUCCESS" }, 2, 500);
    expect(Object.fromEntries(query)).toEqual({ components: "acme_orders", impactSoftwareQualities: "SECURITY", resolved: "false", ps: "500", p: "2" });
  });

  it("del PR o la rama que se analizó, según la tarea", () => {
    expect(issueQuery(task, { status: "SUCCESS", pullRequest: "7", branch: "feature/x" }, 1, 500).get("pullRequest")).toBe("7");
    expect(issueQuery(task, { status: "SUCCESS", pullRequest: "7" }, 1, 500).has("branch")).toBe(false);
    expect(issueQuery(task, { status: "SUCCESS", branch: "feature/x" }, 1, 500).get("branch")).toBe("feature/x");
  });
});

describe("severidad", () => {
  it.each([
    ["BLOCKER", "critical"],
    ["HIGH", "high"],
    ["MEDIUM", "medium"],
    ["LOW", "low"],
    ["INFO", "low"],
  ])("impacto SECURITY %s → %s", (impact, severity) => {
    expect(severityOf(issue({ impacts: [{ softwareQuality: "SECURITY", severity: impact }] }))).toBe(severity);
  });

  it("toma el impacto de seguridad aunque haya otros", () => {
    const impacts = [
      { softwareQuality: "MAINTAINABILITY", severity: "LOW" },
      { softwareQuality: "SECURITY", severity: "BLOCKER" },
    ];
    expect(severityOf(issue({ impacts }))).toBe("critical");
  });

  it.each([
    ["BLOCKER", "critical"],
    ["CRITICAL", "high"],
    ["MAJOR", "medium"],
    ["MINOR", "low"],
  ])("en un servidor sin impactos, vulnerabilidad %s → %s", (legacy, severity) => {
    expect(severityOf(issue({ impacts: undefined, type: "VULNERABILITY", severity: legacy }))).toBe(severity);
  });

  it("una severidad desconocida cuenta como high, para que no pase sin bloquear", () => {
    expect(severityOf(issue({ impacts: [{ softwareQuality: "SECURITY", severity: "NEW" }] }))).toBe("high");
  });

  it("lo que no es de seguridad no cuenta, aunque el servidor ignore el filtro", () => {
    expect(severityOf(issue({ impacts: [{ softwareQuality: "RELIABILITY", severity: "HIGH" }] }))).toBeUndefined();
    expect(severityOf(issue({ impacts: undefined, type: "CODE_SMELL", severity: "BLOCKER" }))).toBeUndefined();
  });
});

describe("SARIF", () => {
  it("ruta desde la raíz del repositorio, región y severidad para el gate", () => {
    const { runs } = toSarif([issue()], task, "apps/orders");
    expect(runs[0]!.tool.driver).toEqual({ name: "SonarQube", informationUri: task.serverUrl, rules: [{ id: "javascript:S5547" }] });
    expect(runs[0]!.results).toEqual([
      {
        ruleId: "javascript:S5547",
        level: "error",
        message: { text: "Use a strong cipher algorithm." },
        locations: [
          { physicalLocation: { artifactLocation: { uri: "apps/orders/src/cipher.js" }, region: { startLine: 2, endLine: 2, startColumn: 53, endColumn: 66 } } },
        ],
        properties: { severity: "high", "sonarqube-issue": "I1" },
      },
    ]);
  });

  it("en un proyecto de una unidad, la ruta queda tal cual", () => {
    expect(toSarif([issue()], task, ".").runs[0]!.results[0]!.locations[0]!.physicalLocation.artifactLocation.uri).toBe("src/cipher.js");
  });

  it("sin rango, la línea; sin línea, sin región", () => {
    const [withLine, withoutLine] = toSarif([issue({ textRange: undefined }), issue({ key: "I2", textRange: undefined, line: undefined })], task, ".").runs[0]!.results;
    expect(withLine!.locations[0]!.physicalLocation.region).toEqual({ startLine: 2 });
    expect(withoutLine!.locations[0]!.physicalLocation).not.toHaveProperty("region");
  });

  it("descarta lo que no es vulnerabilidad y ordena de más a menos grave", () => {
    const issues = [
      issue({ key: "low", impacts: [{ softwareQuality: "SECURITY", severity: "LOW" }] }),
      issue({ key: "smell", impacts: [{ softwareQuality: "MAINTAINABILITY", severity: "HIGH" }] }),
      issue({ key: "blocker", impacts: [{ softwareQuality: "SECURITY", severity: "BLOCKER" }] }),
    ];
    const results = toSarif(issues, task, ".").runs[0]!.results;
    expect(results.map((r) => [r.properties["sonarqube-issue"], r.level])).toEqual([
      ["blocker", "error"],
      ["low", "note"],
    ]);
  });

  it("sin análisis, un SARIF sin resultados", () => {
    expect(emptySarif("").runs).toEqual([{ tool: { driver: { name: "SonarQube", informationUri: "https://www.sonarsource.com", rules: [] } }, results: [] }]);
  });
});
