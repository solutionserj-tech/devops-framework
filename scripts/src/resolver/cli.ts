/**
 * Resolver de .devops/config.yml (§05, SDF-23).
 *
 *   node scripts/dist/resolver.cjs \
 *     --config .devops/config.yml \
 *     [--workspace <repo consumidor>] [--framework-root <repo framework>] \
 *     [--input runtime=node --input package-manager=pnpm] \
 *     [--working-directory <raíz del proyecto dentro del repositorio>] \
 *     [--output-file resolved.json]
 *
 * Códigos de salida: 0 configuración válida · 1 configuración inválida · 2 error interno.
 * En GitHub Actions escribe los outputs `config`, `matrix` e `intent`, anotaciones y el job summary.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { readRun, resolveIntent, type Branching } from "../branching/intent";
import { EXIT, resolveFrameworkRoot, resolveWorkspace, runCli } from "../shared/cli";
import { printDiagnostic, writeOutputs } from "../shared/github";
import { reportInvalidConfig, reportMissingConfig, summarizeResolved } from "./report";
import { resolve, type ResolvedProject } from "./resolve";
import type { MatrixEntry } from "./types";

interface Options {
  frameworkRoot: string;
  configPath: string;
  /** `configPath` relativa al repositorio consumidor, para los mensajes. */
  configFile: string;
  inputs: Record<string, string>;
  /** Raíz del proyecto, relativa al repositorio y en disco. */
  workingDirectory: string;
  projectRoot: string;
  outputFile?: string;
}

function main(): number {
  const options = readOptions();
  const { configPath, configFile } = options;

  if (!existsSync(configPath)) {
    reportMissingConfig(configFile);
    return EXIT.failed;
  }

  const result = resolve({ ...options, configText: readFileSync(configPath, "utf8") });
  result.warnings.forEach(printDiagnostic);
  if (!result.ok) {
    reportInvalidConfig(configFile, result.errors);
    return EXIT.failed;
  }

  publish({ ...result, matrix: relativeToRepository(result.matrix, options.workingDirectory) }, options);
  return EXIT.ok;
}

function readOptions(): Options {
  const { values } = parseArgs({
    options: {
      config: { type: "string", default: ".devops/config.yml" },
      workspace: { type: "string" },
      "framework-root": { type: "string" },
      input: { type: "string", multiple: true, default: [] },
      "output-file": { type: "string" },
      "working-directory": { type: "string", default: "." },
    },
    strict: true,
  });
  const workspace = resolveWorkspace(values.workspace);
  const configPath = path.resolve(workspace, values.config);
  const workingDirectory = insideRepository(values["working-directory"]);
  return {
    frameworkRoot: resolveFrameworkRoot(values["framework-root"]),
    configPath,
    configFile: toPosix(path.relative(workspace, configPath)),
    inputs: parseInputPairs(values.input),
    workingDirectory,
    projectRoot: path.join(workspace, workingDirectory),
    outputFile: values["output-file"],
  };
}

function parseInputPairs(pairs: readonly string[]): Record<string, string> {
  const inputs: Record<string, string> = {};
  for (const pair of pairs) {
    const separator = pair.indexOf("=");
    if (separator <= 0) throw new Error(`--input debe tener la forma nombre=valor; se recibió "${pair}".`);
    inputs[pair.slice(0, separator)] = pair.slice(separator + 1);
  }
  return inputs;
}

function insideRepository(workingDirectory: string): string {
  const normalized = path.posix.normalize(toPosix(workingDirectory));
  if (/^\.\.(\/|$)/.test(normalized) || path.posix.isAbsolute(normalized)) {
    throw new Error(`--working-directory debe ser una ruta dentro del repositorio; se recibió "${workingDirectory}".`);
  }
  return normalized;
}

/**
 * Las rutas de la matrix son relativas a la raíz del proyecto; se devuelven
 * relativas a la raíz del repositorio para que los jobs las usen directamente.
 */
function relativeToRepository(matrix: MatrixEntry[], workingDirectory: string): MatrixEntry[] {
  return matrix.map((unit) => ({ ...unit, path: path.posix.join(workingDirectory, unit.path) }));
}

/** Entrega el resultado al runner y al archivo pedido; en local, sin ninguno de los dos, lo imprime. */
function publish(project: ResolvedProject, { configFile, outputFile }: Options): void {
  const { config, matrix, sources } = project;
  const run = readRun(process.env);
  const intent = run && resolveIntent(config.branching as unknown as Branching, run);
  const json = JSON.stringify({ config, matrix, intent, sources }, null, 2);

  const inActions = writeOutputs({ config: JSON.stringify(config), matrix: JSON.stringify(matrix), intent: intent ?? "" });
  if (outputFile) writeFileSync(outputFile, `${json}\n`);
  summarizeResolved(configFile, project, intent);

  if (inActions || outputFile) console.error(`✔ ${configFile}: configuración válida.`);
  else console.log(json);
}

const toPosix = (file: string): string => file.split(path.sep).join("/");

runCli("del resolver", main);
