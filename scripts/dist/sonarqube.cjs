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

// scripts/src/sonarqube/cli.ts
var import_node_fs2 = require("node:fs");
var import_node_path2 = __toESM(require("node:path"), 1);
var import_node_util = require("node:util");

// scripts/src/shared/cli.ts
var import_node_path = __toESM(require("node:path"), 1);

// scripts/src/shared/annotations.ts
var escapeData = (s) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
var escapeProperty = (s) => escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
function annotation(d) {
  const props = [
    d.file && `file=${escapeProperty(d.file)}`,
    d.line && `line=${d.line}`,
    d.col && `col=${d.col}`,
    `title=${escapeProperty(d.title ?? (d.severity === "error" ? "Configuraci\xF3n inv\xE1lida" : "Aviso de configuraci\xF3n"))}`
  ].filter(Boolean);
  const body = d.hint ? `${d.message}
${d.hint}` : d.message;
  return `::${d.severity} ${props.join(",")}::${escapeData(body)}`;
}
function humanReadable(d) {
  const where = d.file ? `${d.file}${d.line ? `:${d.line}${d.col ? `:${d.col}` : ""}` : ""}` : "(workflow)";
  return [`${d.severity === "error" ? "\u2716" : "\u26A0"} ${where}  ${d.message}`, d.hint && `    ${d.hint}`].filter(Boolean).join("\n");
}

// scripts/src/shared/cli.ts
var EXIT = { ok: 0, failed: 1, internal: 2 };
function resolveWorkspace(option) {
  return import_node_path.default.resolve(option ?? process.env.GITHUB_WORKSPACE ?? process.cwd());
}
function runCli(engine, main2) {
  const fail = (err) => {
    console.log(`::error title=Error interno ${engine}::${escapeData(err instanceof Error ? err.message : String(err))}`);
    console.error(err);
    process.exitCode = EXIT.internal;
  };
  try {
    const code = main2();
    if (typeof code === "number") process.exitCode = code;
    else code.then((value) => process.exitCode = value, fail);
  } catch (err) {
    fail(err);
  }
}

// scripts/src/shared/github.ts
var import_node_fs = require("node:fs");
function printDiagnostic(diagnostic) {
  console.log(annotation(diagnostic));
  console.error(humanReadable(diagnostic));
}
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

// scripts/src/sonarqube/plan.ts
var CLOUD_URL = "https://sonarcloud.io";
var TESTS = {
  node: ["**/*.test.*", "**/*.spec.*", "**/__tests__/**", "test/**", "tests/**"],
  python: ["tests/**", "**/test_*.py", "**/*_test.py"],
  java: ["**/src/test/**"]
};
var EXCLUDED = {
  node: ["node_modules/**", "coverage/**", "dist/**", "build/**"],
  python: [".venv/**", "coverage/**", "build/**", "dist/**"],
  java: ["**/target/**"]
};
function defaultProjectKey(repository) {
  return repository.replace("/", "_");
}
function projectKey({ sonarqube, repository, structure, unit }) {
  const base = sonarqube["project-key"] || defaultProjectKey(repository);
  return structure === "monorepo" ? `${base}_${unit.name.replace(/[^A-Za-z0-9_.:-]+/g, "_")}` : base;
}
function isDefaultBranch({ event, ref, defaultBranch }) {
  return event !== "pull_request" && event !== "pull_request_target" && ref === `refs/heads/${defaultBranch}`;
}
function plan(input) {
  const { sonarqube, language } = input;
  if (sonarqube.enabled !== true) return { action: "skip", reason: "La configuraci\xF3n tiene sonarqube.enabled desactivado." };
  if (sonarqube.edition === "community" && !isDefaultBranch(input)) {
    return {
      action: "skip",
      reason: `SonarQube Community Build solo analiza la rama principal (${input.defaultBranch}): los PR y las dem\xE1s ramas necesitan Developer Edition o SonarQube Cloud.`
    };
  }
  const hostUrl = input.hostUrl.trim() || (sonarqube.edition === "cloud" ? CLOUD_URL : "");
  if (!hostUrl) {
    return {
      action: "error",
      message: "Falta la URL del servidor de SonarQube.",
      hint: "Crea la variable SONAR_HOST_URL en el repositorio o en la organizaci\xF3n, p. ej. https://sonarqube.example.com."
    };
  }
  const key = projectKey(input);
  const warnings = [];
  const args = [`-Dsonar.projectKey=${key}`];
  if (sonarqube.edition === "cloud") args.push(`-Dsonar.organization=${sonarqube.organization}`);
  args.push("-Dsonar.qualitygate.wait=true");
  if (input.exists("sonar-project.properties")) return { action: "scan", hostUrl, projectKey: key, args, warnings };
  const tests = TESTS[language];
  if (tests) {
    args.push(
      "-Dsonar.sources=.",
      "-Dsonar.tests=.",
      `-Dsonar.exclusions=${[...EXCLUDED[language], ...tests].join(",")}`,
      `-Dsonar.test.inclusions=${tests.join(",")}`
    );
  }
  const coverage = coverageArgs(input);
  if (coverage.missing) warnings.push(coverage.missing);
  args.push(...coverage.args);
  return { action: "scan", hostUrl, projectKey: key, args, warnings };
}
function coverageArgs({ language, exists, glob }) {
  if (language === "node") {
    return exists("coverage/lcov.info") ? { args: ["-Dsonar.javascript.lcov.reportPaths=coverage/lcov.info"] } : { args: [], missing: "El script coverage no gener\xF3 coverage/lcov.info: a\xF1ade el reporter lcov para que SonarQube reciba la cobertura." };
  }
  if (language === "python") {
    return exists("coverage/coverage.xml") ? { args: ["-Dsonar.python.coverage.reportPaths=coverage/coverage.xml"] } : { args: [], missing: "No se gener\xF3 coverage/coverage.xml: SonarQube no recibir\xE1 la cobertura." };
  }
  if (language === "java") {
    const reports = [...["target/site/jacoco/jacoco.xml"].filter(exists), ...glob("*/target/site/jacoco/jacoco.xml")];
    const binaries = [...["target/classes"].filter(exists), ...glob("*/target/classes")];
    const args = binaries.length > 0 ? [`-Dsonar.java.binaries=${binaries.join(",")}`] : [];
    return reports.length > 0 ? { args: [...args, `-Dsonar.coverage.jacoco.xmlReportPaths=${reports.join(",")}`] } : { args, missing: "JaCoCo no gener\xF3 jacoco.xml: SonarQube no recibir\xE1 la cobertura." };
  }
  return { args: [] };
}

// scripts/src/sonarqube/cli.ts
var TITLE = "SonarQube";
function main() {
  const { values } = (0, import_node_util.parseArgs)({
    options: {
      "working-directory": { type: "string", default: "." },
      "unit-name": { type: "string", default: "" },
      workspace: { type: "string" }
    }
  });
  const unitPath = values["working-directory"];
  const root = import_node_path2.default.resolve(resolveWorkspace(values.workspace), unitPath);
  const config = JSON.parse(process.env.CONFIG || "{}");
  const result = plan({
    sonarqube: config.sonarqube ?? {},
    language: config.runtime?.language ?? "",
    structure: config.project?.structure ?? "single",
    unit: { name: values["unit-name"] || import_node_path2.default.basename(root), path: unitPath },
    event: process.env.EVENT_NAME ?? "",
    ref: process.env.REF ?? "",
    defaultBranch: process.env.DEFAULT_BRANCH ?? "main",
    repository: process.env.GITHUB_REPOSITORY ?? "",
    hostUrl: process.env.HOST_URL ?? "",
    exists: (file) => (0, import_node_fs2.existsSync)(import_node_path2.default.join(root, file)),
    glob: (pattern) => globOneLevel(root, pattern)
  });
  if (result.action === "error") {
    print("error", result.message, result.hint);
    return EXIT.failed;
  }
  if (result.action === "skip") {
    console.log(`::notice title=${TITLE}::${result.reason}`);
    appendSummary(`### \u23ED\uFE0F SonarQube: sin an\xE1lisis

${result.reason}
`);
    writeOutputs({ skip: result.reason, "host-url": "", "project-key": "", args: "" });
    return EXIT.ok;
  }
  for (const warning of result.warnings) print("warning", warning);
  writeOutputs({ skip: "", "host-url": result.hostUrl, "project-key": result.projectKey, args: result.args.join(" ") });
  return EXIT.ok;
}
function globOneLevel(root, pattern) {
  const [first, ...rest] = pattern.split("/");
  if (first !== "*") return (0, import_node_fs2.existsSync)(import_node_path2.default.join(root, pattern)) ? [pattern] : [];
  const tail = rest.join("/");
  return (0, import_node_fs2.readdirSync)(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && (0, import_node_fs2.existsSync)(import_node_path2.default.join(root, entry.name, tail))).map((entry) => `${entry.name}/${tail}`).sort();
}
function print(severity, message, hint) {
  printDiagnostic({ severity, path: "sonarqube", pointer: "/sonarqube", keyword: "sonarqube", title: TITLE, message, hint });
}
runCli("de SonarQube", main);
