/** Resolución de la configuración (§05, SDF-23): cada etapa vive en stages/. */
import type { Diagnostic } from "../shared/diagnostics";
import { locateByOrigin } from "./locate";
import { loadPolicies } from "./policies";
import { loadConfigSchema } from "./schema";
import { findUnavailableCapabilities } from "./stages/capabilities";
import { enforceAndCheck } from "./stages/checks";
import { parseInputs, type WorkflowInputs } from "./stages/inputs";
import { applyLayers } from "./stages/layers";
import { buildMatrix } from "./stages/matrix";
import { readConfig, validateConfig } from "./stages/read-config";
import type { JsonObject, MatrixEntry, Source } from "./types";

export interface ResolveOptions {
  /** Raíz del repositorio del framework (contiene configs/). */
  frameworkRoot: string;
  /** Raíz del proyecto en disco, donde se buscan los paquetes de un monorepo. */
  projectRoot: string;
  /** Contenido de .devops/config.yml del repositorio consumidor. */
  configText: string;
  /** Ruta de config.yml relativa al repositorio consumidor, para los mensajes. */
  configFile: string;
  /** Inputs del workflow por nombre (p. ej. { runtime: "node" }). */
  inputs?: WorkflowInputs;
}

export interface ResolvedProject {
  config: JsonObject;
  matrix: MatrixEntry[];
  /** Capa que aportó cada valor de `config`. */
  sources: Record<string, Source>;
  warnings: Diagnostic[];
}

export type ResolveResult =
  | ({ ok: true } & ResolvedProject)
  | { ok: false; errors: Diagnostic[]; warnings: Diagnostic[] };

const invalid = (errors: Diagnostic[]): ResolveResult => ({ ok: false, errors, warnings: [] });

export function resolve({ frameworkRoot, projectRoot, configText, configFile, inputs = {} }: ResolveOptions): ResolveResult {
  const schema = loadConfigSchema(frameworkRoot);

  const userConfig = readConfig(configText, configFile);
  if (!userConfig.ok) return invalid(userConfig.errors);

  const policies = loadPolicies(frameworkRoot);
  const configErrors = validateConfig(userConfig.value, schema, policies);
  if (configErrors.length) return invalid(configErrors);

  const inputValues = parseInputs(inputs, schema.schema);
  if (!inputValues.ok) return invalid(inputValues.errors);

  const layers = applyLayers(frameworkRoot, userConfig.value, inputValues.value);
  const issues = enforceAndCheck(layers.config, schema, policies);
  if (issues.length) return invalid(issues.map((issue) => locateByOrigin(issue, layers)));

  const config = layers.config.value;
  const matrix = buildMatrix(config, projectRoot);
  if (matrix.issues.length) return invalid(matrix.issues.map((issue) => locateByOrigin(issue, layers)));

  const warnings = findUnavailableCapabilities(config, frameworkRoot);
  return {
    ok: true,
    config,
    matrix: matrix.units,
    sources: layers.config.sources(),
    warnings: warnings.map((issue) => locateByOrigin(issue, layers)),
  };
}
