const importMetaUrl = require("node:url").pathToFileURL(__filename).href;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// scripts/src/sonarqube/sast-cli.ts
var import_node_fs2 = require("node:fs");
var import_node_path2 = __toESM(require("node:path"), 1);

// scripts/src/shared/annotations.ts
var escapeData = (s) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
var escapeProperty = (s) => escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

// scripts/src/shared/cli.ts
var EXIT = { ok: 0, failed: 1, internal: 2 };
function runCli(engine, main2) {
  const fail2 = (err) => {
    console.log(`::error title=Error interno ${engine}::${escapeData(err instanceof Error ? err.message : String(err))}`);
    console.error(err);
    process.exitCode = EXIT.internal;
  };
  try {
    const code = main2();
    if (typeof code === "number") process.exitCode = code;
    else code.then((value) => process.exitCode = value, fail2);
  } catch (err) {
    fail2(err);
  }
}

// scripts/src/shared/github.ts
var import_node_fs = require("node:fs");
function writeOutputs(values) {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return false;
  for (const [name, value] of Object.entries(values)) (0, import_node_fs.appendFileSync)(file, `${name}=${value}
`);
  return true;
}
function appendSummary(markdown) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) (0, import_node_fs.appendFileSync)(file, markdown);
}

// scripts/src/sonarqube/sarif.ts
var import_node_path = __toESM(require("node:path"), 1);
var SEVERITIES = ["critical", "high", "medium", "low"];
var IMPACT = { BLOCKER: "critical", HIGH: "high", MEDIUM: "medium", LOW: "low", INFO: "low" };
var LEGACY = { BLOCKER: "critical", CRITICAL: "high", MAJOR: "medium", MINOR: "low", INFO: "low" };
function parseReportTask(text) {
  const values = Object.fromEntries(
    text.split(/\r?\n/).map((line) => /^([^=]+)=(.*)$/.exec(line)).flatMap((match) => match ? [[match[1].trim(), match[2].trim()]] : [])
  );
  const { projectKey, serverUrl, dashboardUrl = "", ceTaskId } = values;
  return projectKey && serverUrl && ceTaskId ? { projectKey, serverUrl, dashboardUrl, ceTaskId } : void 0;
}
function issueQuery(task, ce, page, pageSize) {
  const query = new URLSearchParams({
    components: task.projectKey,
    impactSoftwareQualities: "SECURITY",
    resolved: "false",
    ps: String(pageSize),
    p: String(page)
  });
  if (ce.pullRequest) query.set("pullRequest", ce.pullRequest);
  else if (ce.branch) query.set("branch", ce.branch);
  return query;
}
function severityOf(issue) {
  const security = issue.impacts?.find((impact) => impact.softwareQuality === "SECURITY");
  if (security) return IMPACT[security.severity] ?? "high";
  if (!issue.impacts?.length && issue.type === "VULNERABILITY") return LEGACY[issue.severity ?? ""] ?? "high";
  return void 0;
}
function toSarif(issues, task, unitPath) {
  const results = issues.flatMap((issue) => {
    const severity = severityOf(issue);
    return severity ? [result(issue, severity, task.projectKey, unitPath)] : [];
  });
  results.sort((a, b) => SEVERITIES.indexOf(a.properties.severity) - SEVERITIES.indexOf(b.properties.severity));
  return sarif(task.serverUrl, results);
}
function emptySarif(serverUrl) {
  return sarif(serverUrl, []);
}
function sarif(serverUrl, results) {
  const rules = [...new Set(results.map((r) => r.ruleId))].map((id) => ({ id }));
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{ tool: { driver: { name: "SonarQube", informationUri: serverUrl || "https://www.sonarsource.com", rules } }, results }]
  };
}
function result(issue, severity, projectKey, unitPath) {
  const file = issue.component.startsWith(`${projectKey}:`) ? issue.component.slice(projectKey.length + 1) : "";
  const uri = import_node_path.default.posix.join(unitPath.replace(/\\/g, "/"), file || ".");
  const range = issue.textRange;
  const region = range ? { startLine: range.startLine, endLine: range.endLine, startColumn: range.startOffset + 1, endColumn: range.endOffset + 1 } : issue.line ? { startLine: issue.line } : void 0;
  return {
    ruleId: issue.rule,
    level: severity === "critical" || severity === "high" ? "error" : severity === "medium" ? "warning" : "note",
    message: { text: issue.message },
    locations: [{ physicalLocation: { artifactLocation: { uri }, ...region && { region } } }],
    properties: { severity, "sonarqube-issue": issue.key }
  };
}

// scripts/src/sonarqube/sast-cli.ts
var TITLE = "SAST (SonarQube)";
var PAGE_SIZE = 500;
var MAX_ISSUES = 1e4;
var MAX_ANNOTATIONS = 10;
var MAX_ROWS = 50;
async function main() {
  const { TOKEN = "", SKIP = "", REPORT_TASK = "", OUTPUT = "", HOST_URL = "", WORKING_DIRECTORY = "." } = process.env;
  if (!OUTPUT) throw new Error("Falta OUTPUT: la ruta del SARIF.");
  if (SKIP) {
    save(OUTPUT, emptySarif(HOST_URL));
    appendSummary(`### \u23ED\uFE0F ${TITLE}: sin an\xE1lisis

${SKIP}
`);
    writeOutputs({ findings: "0" });
    return EXIT.ok;
  }
  const task = (0, import_node_fs2.existsSync)(REPORT_TASK) ? parseReportTask((0, import_node_fs2.readFileSync)(REPORT_TASK, "utf8")) : void 0;
  if (!task) return fail("El an\xE1lisis no lleg\xF3 a SonarQube, as\xED que no hay resultado de SAST. Revisa el paso del scanner.");
  try {
    return await exportFindings(task, client(task.serverUrl, TOKEN), OUTPUT, WORKING_DIRECTORY);
  } catch (err) {
    if (err instanceof ApiError) return fail(err.message);
    throw err;
  }
}
async function exportFindings(task, api, output, unitPath) {
  const { task: ce } = await api("api/ce/task", new URLSearchParams({ id: task.ceTaskId }));
  if (ce.status !== "SUCCESS") return fail(`SonarQube no termin\xF3 de procesar el an\xE1lisis (estado ${ce.status}).`);
  const issues = [];
  for (let page = 1; issues.length < MAX_ISSUES; page++) {
    const body = await api("api/issues/search", issueQuery(task, ce, page, PAGE_SIZE));
    issues.push(...body.issues);
    if (body.issues.length < PAGE_SIZE || issues.length >= body.paging.total) break;
  }
  const sarif2 = toSarif(issues, task, unitPath);
  save(output, sarif2);
  const results = sarif2.runs[0].results;
  results.slice(0, MAX_ANNOTATIONS).forEach(annotate);
  console.log(`${TITLE}: ${count(results.length)}.`);
  appendSummary(summary(results, task.dashboardUrl));
  writeOutputs({ findings: String(results.length) });
  return EXIT.ok;
}
var ApiError = class extends Error {
};
function client(serverUrl, token) {
  const base = serverUrl.endsWith("/") ? serverUrl : `${serverUrl}/`;
  return async (endpoint, query) => {
    const url = new URL(`${endpoint}?${query}`, base);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    if (!response.ok) {
      const hint = response.status === 401 || response.status === 403 ? " Comprueba que SONAR_TOKEN puede ver el proyecto." : "";
      throw new ApiError(`SonarQube respondi\xF3 ${response.status} a ${endpoint}.${hint}`);
    }
    return await response.json();
  };
}
function fail(message) {
  console.log(`::error title=${escapeProperty(TITLE)}::${escapeData(message)}`);
  return EXIT.failed;
}
function save(file, sarif2) {
  (0, import_node_fs2.mkdirSync)(import_node_path2.default.dirname(file), { recursive: true });
  (0, import_node_fs2.writeFileSync)(file, JSON.stringify(sarif2));
}
function annotate({ ruleId, level, message, locations, properties }) {
  const { artifactLocation, region } = locations[0].physicalLocation;
  const props = [`title=${escapeProperty(`${TITLE} \xB7 ${properties.severity}`)}`, `file=${escapeProperty(artifactLocation.uri)}`];
  if (region?.startLine) props.push(`line=${region.startLine}`);
  console.log(`::${level === "error" ? "error" : "warning"} ${props.join(",")}::${escapeData(`${ruleId}: ${message.text}`)}`);
}
function summary(results, dashboard) {
  const link = dashboard ? `
[Ver el an\xE1lisis en SonarQube](${dashboard})
` : "";
  if (results.length === 0) return `### \u2705 ${TITLE}: sin vulnerabilidades
${link}`;
  const counts = SEVERITIES.map((name) => [results.filter((r) => r.properties.severity === name).length, name]).filter(([amount]) => amount > 0).map((pair) => pair.join(" ")).join(", ");
  const rows = results.slice(0, MAX_ROWS).map(({ ruleId, message, locations, properties }) => {
    const { artifactLocation, region } = locations[0].physicalLocation;
    return `| ${properties.severity} | ${cell(ruleId)} | ${cell(`${artifactLocation.uri}:${region?.startLine ?? 1}`)} | ${cell(message.text)} |`;
  });
  const rest = results.length > MAX_ROWS ? `
Y ${results.length - MAX_ROWS} m\xE1s, en el SARIF.
` : "";
  return `### \u26A0\uFE0F ${TITLE}: ${count(results.length)} (${counts})

| Severidad | Regla | Ubicaci\xF3n | Detalle |
|---|---|---|---|
${rows.join("\n")}
${rest}${link}`;
}
function count(amount) {
  return `${amount} ${amount === 1 ? "vulnerabilidad" : "vulnerabilidades"}`;
}
function cell(text) {
  return `<code>${text.replace(/[&<>|`\r\n]/g, (char) => `&#${char.charCodeAt(0)};`)}</code>`;
}
runCli("de SAST", main);
