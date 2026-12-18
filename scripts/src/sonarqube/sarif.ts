/**
 * SAST con SonarQube (§3.2 · SDF-49, ADR 0009 y 0018): las vulnerabilidades del análisis, en el
 * SARIF común que lee security-gate (ADR 0014).
 *
 * Solo cuentan las vulnerabilidades abiertas. Los security hotspots no son hallazgos sino código
 * que alguien debe revisar en SonarQube; los controla su quality gate.
 */
import path from "node:path";

export const SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Lo que el scanner deja en <sonar.working.directory>/report-task.txt. */
export interface ReportTask {
  projectKey: string;
  serverUrl: string;
  dashboardUrl: string;
  ceTaskId: string;
}

/** Tarea del Compute Engine (api/ce/task). branch y pullRequest solo existen en Cloud y Developer o superior. */
export interface CeTask {
  status: string;
  branch?: string;
  pullRequest?: string;
}

export interface SonarIssue {
  key: string;
  rule: string;
  component: string;
  message: string;
  line?: number;
  textRange?: { startLine: number; endLine: number; startOffset: number; endOffset: number };
  /** Taxonomía de SonarQube 10.2 y posteriores, y de Cloud. */
  impacts?: Array<{ softwareQuality: string; severity: string }>;
  /** Taxonomía anterior. */
  type?: string;
  severity?: string;
}

export interface Region {
  startLine: number;
  endLine?: number;
  startColumn?: number;
  endColumn?: number;
}

export interface SarifResult {
  ruleId: string;
  level: "error" | "warning" | "note";
  message: { text: string };
  locations: Array<{ physicalLocation: { artifactLocation: { uri: string }; region?: Region } }>;
  properties: { severity: Severity; "sonarqube-issue": string };
}

export interface Sarif {
  $schema: string;
  version: "2.1.0";
  runs: Array<{ tool: { driver: { name: string; informationUri: string; rules: Array<{ id: string }> } }; results: SarifResult[] }>;
}

/** Impacto SECURITY (Clean Code) o, en un servidor anterior a 10.2, la severidad de la vulnerabilidad. */
const IMPACT: Record<string, Severity> = { BLOCKER: "critical", HIGH: "high", MEDIUM: "medium", LOW: "low", INFO: "low" };
const LEGACY: Record<string, Severity> = { BLOCKER: "critical", CRITICAL: "high", MAJOR: "medium", MINOR: "low", INFO: "low" };

export function parseReportTask(text: string): ReportTask | undefined {
  const values = Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((line) => /^([^=]+)=(.*)$/.exec(line))
      .flatMap((match) => (match ? [[match[1]!.trim(), match[2]!.trim()]] : [])),
  );
  const { projectKey, serverUrl, dashboardUrl = "", ceTaskId } = values;
  return projectKey && serverUrl && ceTaskId ? { projectKey, serverUrl, dashboardUrl, ceTaskId } : undefined;
}

/** Filtro de api/issues/search: vulnerabilidades abiertas de la rama o el PR que se analizó. */
export function issueQuery(task: ReportTask, ce: CeTask, page: number, pageSize: number): URLSearchParams {
  const query = new URLSearchParams({
    components: task.projectKey,
    impactSoftwareQualities: "SECURITY",
    resolved: "false",
    ps: String(pageSize),
    p: String(page),
  });
  if (ce.pullRequest) query.set("pullRequest", ce.pullRequest);
  else if (ce.branch) query.set("branch", ce.branch);
  return query;
}

/**
 * Severidad de una vulnerabilidad, o undefined si no lo es. El filtro se repite aquí porque un
 * servidor que no conoce impactSoftwareQualities lo ignora y devuelve todas las incidencias.
 */
export function severityOf(issue: SonarIssue): Severity | undefined {
  const security = issue.impacts?.find((impact) => impact.softwareQuality === "SECURITY");
  if (security) return IMPACT[security.severity] ?? "high";
  if (!issue.impacts?.length && issue.type === "VULNERABILITY") return LEGACY[issue.severity ?? ""] ?? "high";
  return undefined;
}

export function toSarif(issues: readonly SonarIssue[], task: ReportTask, unitPath: string): Sarif {
  const results = issues.flatMap((issue) => {
    const severity = severityOf(issue);
    return severity ? [result(issue, severity, task.projectKey, unitPath)] : [];
  });
  results.sort((a, b) => SEVERITIES.indexOf(a.properties.severity) - SEVERITIES.indexOf(b.properties.severity));
  return sarif(task.serverUrl, results);
}

/** Sin análisis (Community Build en un PR): un SARIF sin resultados, para que el gate sepa que el control terminó. */
export function emptySarif(serverUrl: string): Sarif {
  return sarif(serverUrl, []);
}

function sarif(serverUrl: string, results: SarifResult[]): Sarif {
  const rules = [...new Set(results.map((r) => r.ruleId))].map((id) => ({ id }));
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{ tool: { driver: { name: "SonarQube", informationUri: serverUrl || "https://www.sonarsource.com", rules } }, results }],
  };
}

function result(issue: SonarIssue, severity: Severity, projectKey: string, unitPath: string): SarifResult {
  const file = issue.component.startsWith(`${projectKey}:`) ? issue.component.slice(projectKey.length + 1) : "";
  const uri = path.posix.join(unitPath.replace(/\\/g, "/"), file || ".");
  const range = issue.textRange;
  const region: Region | undefined = range
    ? { startLine: range.startLine, endLine: range.endLine, startColumn: range.startOffset + 1, endColumn: range.endOffset + 1 }
    : issue.line
      ? { startLine: issue.line }
      : undefined;
  return {
    ruleId: issue.rule,
    level: severity === "critical" || severity === "high" ? "error" : severity === "medium" ? "warning" : "note",
    message: { text: issue.message },
    locations: [{ physicalLocation: { artifactLocation: { uri }, ...(region && { region }) } }],
    properties: { severity, "sonarqube-issue": issue.key },
  };
}
