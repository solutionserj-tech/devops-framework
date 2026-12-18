/**
 * SAST con SonarQube (§3.2 · SDF-49, ADR 0018): deja en un SARIF las vulnerabilidades del análisis
 * que acaba de hacer sonarqube-scan, para security-gate.
 *
 *   TOKEN=… SKIP=<motivo o vacío> REPORT_TASK=<report-task.txt> OUTPUT=<sast.sarif> \
 *     HOST_URL=… WORKING_DIRECTORY=<unidad> node scripts/dist/sonarqube-sast.cjs
 *
 * Con SKIP (Community Build en un PR) deja un SARIF vacío: el control terminó sin análisis.
 * Sin report-task.txt el análisis no llegó al servidor, y no deja SARIF: el gate lo detecta.
 * Outputs: `findings`. Códigos de salida: 0 correcto · 1 sin resultado · 2 error interno.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { escapeData, escapeProperty } from "../shared/annotations";
import { EXIT, runCli } from "../shared/cli";
import { appendSummary, writeOutputs } from "../shared/github";
import { emptySarif, issueQuery, parseReportTask, SEVERITIES, toSarif, type CeTask, type ReportTask, type Sarif, type SonarIssue } from "./sarif";

const TITLE = "SAST (SonarQube)";
const PAGE_SIZE = 500;
/** api/issues/search no pagina más allá de 10 000 resultados. */
const MAX_ISSUES = 10_000;
const MAX_ANNOTATIONS = 10;
const MAX_ROWS = 50;

async function main(): Promise<number> {
  const { TOKEN = "", SKIP = "", REPORT_TASK = "", OUTPUT = "", HOST_URL = "", WORKING_DIRECTORY = "." } = process.env;
  if (!OUTPUT) throw new Error("Falta OUTPUT: la ruta del SARIF.");

  if (SKIP) {
    save(OUTPUT, emptySarif(HOST_URL));
    appendSummary(`### ⏭️ ${TITLE}: sin análisis\n\n${SKIP}\n`);
    writeOutputs({ findings: "0" });
    return EXIT.ok;
  }

  const task = existsSync(REPORT_TASK) ? parseReportTask(readFileSync(REPORT_TASK, "utf8")) : undefined;
  if (!task) return fail("El análisis no llegó a SonarQube, así que no hay resultado de SAST. Revisa el paso del scanner.");

  try {
    return await exportFindings(task, client(task.serverUrl, TOKEN), OUTPUT, WORKING_DIRECTORY);
  } catch (err) {
    if (err instanceof ApiError) return fail(err.message);
    throw err;
  }
}

async function exportFindings(task: ReportTask, api: Api, output: string, unitPath: string): Promise<number> {
  const { task: ce } = await api<{ task: CeTask }>("api/ce/task", new URLSearchParams({ id: task.ceTaskId }));
  if (ce.status !== "SUCCESS") return fail(`SonarQube no terminó de procesar el análisis (estado ${ce.status}).`);

  const issues: SonarIssue[] = [];
  for (let page = 1; issues.length < MAX_ISSUES; page++) {
    const body = await api<{ issues: SonarIssue[]; paging: { total: number } }>("api/issues/search", issueQuery(task, ce, page, PAGE_SIZE));
    issues.push(...body.issues);
    if (body.issues.length < PAGE_SIZE || issues.length >= body.paging.total) break;
  }

  const sarif = toSarif(issues, task, unitPath);
  save(output, sarif);
  const results = sarif.runs[0]!.results;
  results.slice(0, MAX_ANNOTATIONS).forEach(annotate);
  console.log(`${TITLE}: ${count(results.length)}.`);
  appendSummary(summary(results, task.dashboardUrl));
  writeOutputs({ findings: String(results.length) });
  return EXIT.ok;
}

/** Respuesta de SonarQube que no permite obtener el resultado: un error de configuración, no del motor. */
class ApiError extends Error {}

type Api = <T>(endpoint: string, query: URLSearchParams) => Promise<T>;

/** El token va en la cabecera; nunca en la URL ni en los mensajes. */
function client(serverUrl: string, token: string): Api {
  const base = serverUrl.endsWith("/") ? serverUrl : `${serverUrl}/`;
  return async (endpoint, query) => {
    const url = new URL(`${endpoint}?${query}`, base);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    if (!response.ok) {
      const hint = response.status === 401 || response.status === 403 ? " Comprueba que SONAR_TOKEN puede ver el proyecto." : "";
      throw new ApiError(`SonarQube respondió ${response.status} a ${endpoint}.${hint}`);
    }
    return (await response.json()) as never;
  };
}

function fail(message: string): number {
  console.log(`::error title=${escapeProperty(TITLE)}::${escapeData(message)}`);
  return EXIT.failed;
}

function save(file: string, sarif: Sarif): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(sarif));
}

function annotate({ ruleId, level, message, locations, properties }: Sarif["runs"][number]["results"][number]): void {
  const { artifactLocation, region } = locations[0]!.physicalLocation;
  const props = [`title=${escapeProperty(`${TITLE} · ${properties.severity}`)}`, `file=${escapeProperty(artifactLocation.uri)}`];
  if (region?.startLine) props.push(`line=${region.startLine}`);
  console.log(`::${level === "error" ? "error" : "warning"} ${props.join(",")}::${escapeData(`${ruleId}: ${message.text}`)}`);
}

function summary(results: Sarif["runs"][number]["results"], dashboard: string): string {
  const link = dashboard ? `\n[Ver el análisis en SonarQube](${dashboard})\n` : "";
  if (results.length === 0) return `### ✅ ${TITLE}: sin vulnerabilidades\n${link}`;
  const counts = SEVERITIES.map((name) => [results.filter((r) => r.properties.severity === name).length, name] as const)
    .filter(([amount]) => amount > 0)
    .map((pair) => pair.join(" "))
    .join(", ");
  const rows = results.slice(0, MAX_ROWS).map(({ ruleId, message, locations, properties }) => {
    const { artifactLocation, region } = locations[0]!.physicalLocation;
    return `| ${properties.severity} | ${cell(ruleId)} | ${cell(`${artifactLocation.uri}:${region?.startLine ?? 1}`)} | ${cell(message.text)} |`;
  });
  const rest = results.length > MAX_ROWS ? `\nY ${results.length - MAX_ROWS} más, en el SARIF.\n` : "";
  return `### ⚠️ ${TITLE}: ${count(results.length)} (${counts})\n\n| Severidad | Regla | Ubicación | Detalle |\n|---|---|---|---|\n${rows.join("\n")}\n${rest}${link}`;
}

function count(amount: number): string {
  return `${amount} ${amount === 1 ? "vulnerabilidad" : "vulnerabilidades"}`;
}

/** Rutas y mensajes vienen del repositorio analizado: no deben romper la tabla. */
function cell(text: string): string {
  return `<code>${text.replace(/[&<>|`\r\n]/g, (char) => `&#${char.charCodeAt(0)};`)}</code>`;
}

runCli("de SAST", main);
