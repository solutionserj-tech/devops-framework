/**
 * Plan del análisis de SonarQube (§3.5 · SDF-56, ADR 0017).
 *
 *   CONFIG=<configuración resuelta> EVENT_NAME=… REF=… DEFAULT_BRANCH=… HOST_URL=… \
 *     node scripts/dist/sonarqube.cjs --working-directory <unidad> --unit-name <nombre>
 *
 * Outputs: `skip` (motivo, o vacío si se analiza), `host-url`, `project-key` y `args` (propiedades
 * para el scanner, separadas por espacios). Nunca recibe el token.
 * Códigos de salida: 0 correcto · 1 configuración incompleta · 2 error interno.
 */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { EXIT, resolveWorkspace, runCli } from "../shared/cli";
import { appendSummary, printDiagnostic, writeOutputs } from "../shared/github";
import { plan, type SonarConfig } from "./plan";

const TITLE = "SonarQube";

function main(): number {
  const { values } = parseArgs({
    options: {
      "working-directory": { type: "string", default: "." },
      "unit-name": { type: "string", default: "" },
      workspace: { type: "string" },
    },
  });
  const unitPath = values["working-directory"];
  const root = path.resolve(resolveWorkspace(values.workspace), unitPath);
  const config = JSON.parse(process.env.CONFIG || "{}") as {
    sonarqube?: SonarConfig;
    runtime?: { language?: string };
    project?: { structure?: string };
  };

  const result = plan({
    sonarqube: config.sonarqube ?? {},
    language: config.runtime?.language ?? "",
    structure: config.project?.structure ?? "single",
    unit: { name: values["unit-name"] || path.basename(root), path: unitPath },
    event: process.env.EVENT_NAME ?? "",
    ref: process.env.REF ?? "",
    defaultBranch: process.env.DEFAULT_BRANCH ?? "main",
    repository: process.env.GITHUB_REPOSITORY ?? "",
    hostUrl: process.env.HOST_URL ?? "",
    exists: (file) => existsSync(path.join(root, file)),
    glob: (pattern) => globOneLevel(root, pattern),
  });

  if (result.action === "error") {
    print("error", result.message, result.hint);
    return EXIT.failed;
  }
  if (result.action === "skip") {
    console.log(`::notice title=${TITLE}::${result.reason}`);
    appendSummary(`### ⏭️ SonarQube: sin análisis\n\n${result.reason}\n`);
    writeOutputs({ skip: result.reason, "host-url": "", "project-key": "", args: "" });
    return EXIT.ok;
  }
  for (const warning of result.warnings) print("warning", warning);
  writeOutputs({ skip: "", "host-url": result.hostUrl, "project-key": result.projectKey, args: result.args.join(" ") });
  return EXIT.ok;
}

/** Expande un único `*` al principio del patrón: "<dir>/resto". */
function globOneLevel(root: string, pattern: string): string[] {
  const [first, ...rest] = pattern.split("/");
  if (first !== "*") return existsSync(path.join(root, pattern)) ? [pattern] : [];
  const tail = rest.join("/");
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(root, entry.name, tail)))
    .map((entry) => `${entry.name}/${tail}`)
    .sort();
}

function print(severity: "error" | "warning", message: string, hint?: string): void {
  printDiagnostic({ severity, path: "sonarqube", pointer: "/sonarqube", keyword: "sonarqube", title: TITLE, message, hint });
}

runCli("de SonarQube", main);
