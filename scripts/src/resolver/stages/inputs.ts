/** Etapa 2: inputs del workflow que sobrescriben claves de config.yml. */
import { errorDiagnostic, type Diagnostic } from "../../shared/diagnostics";
import { fail, succeed, type Result } from "../../shared/result";
import { splitPath } from "../paths";
import { schemaAt } from "../schema";
import type { Json, JsonObject } from "../types";

/** Inputs que participan en la precedencia (§05, §6.1, §6.2) y la clave de config.yml que sobrescriben. */
const INPUT_PATHS: Readonly<Record<string, string>> = {
  runtime: "runtime.language",
  "runtime-version": "runtime.version",
  "package-manager": "packageManager.name",
  "package-manager-version": "packageManager.version",
  "sast-enabled": "security.sast",
  "sca-enabled": "security.sca",
  "secrets-enabled": "security.secrets",
  "container-scan-enabled": "security.container",
  "iac-scan-enabled": "security.iac",
};

/** Inputs del workflow por nombre. Vacío o ausente significa "no informado". */
export type WorkflowInputs = Readonly<Record<string, string | undefined>>;

export interface InputValue {
  name: string;
  /** Clave de config.yml que sobrescribe. */
  path: string;
  value: Json;
}

export function parseInputs(inputs: WorkflowInputs, schema: JsonObject): Result<InputValue[]> {
  const values: InputValue[] = [];
  const errors: Diagnostic[] = [];

  for (const [name, text] of Object.entries(inputs)) {
    if (!text) continue;
    const path = INPUT_PATHS[name];
    if (path) values.push({ name, path, value: coerce(text, schemaAt(schema, splitPath(path))) });
    else errors.push(unknownInput(name));
  }
  return errors.length ? fail(...errors) : succeed(values);
}

/** Los inputs llegan como texto: se convierten al tipo que declara el schema. */
function coerce(text: string, schema: JsonObject | undefined): Json {
  const type = schema?.type;
  if (type === "boolean" && (text === "true" || text === "false")) return text === "true";
  const isNumeric = text.trim() !== "" && !Number.isNaN(Number(text));
  if ((type === "number" || type === "integer") && isNumeric) return Number(text);
  return text;
}

function unknownInput(name: string): Diagnostic {
  return errorDiagnostic({
    keyword: "input",
    message: `Input desconocido \`${name}\`.`,
    hint: `Inputs que participan en la precedencia: ${Object.keys(INPUT_PATHS).join(", ")}.`,
  });
}
