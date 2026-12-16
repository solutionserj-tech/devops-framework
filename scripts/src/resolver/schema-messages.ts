/** Traduce los errores de JSON Schema (Ajv) a mensajes que dicen qué corregir y dónde. */
import type { ErrorObject } from "ajv/dist/2020";
import type { Diagnostic } from "../shared/diagnostics";
import { formatValue, isPlainObject, joinPath, pointerToSegments } from "./paths";
import { schemaAt } from "./schema";
import { suggest } from "./suggest";
import type { Json, JsonObject } from "./types";

/**
 * Diagnóstico sin ubicación: `segments` es la ruta donde el usuario debe actuar.
 * La ubicación (archivo/línea) la añade quien conoce el origen del valor.
 */
export interface SchemaIssue extends Omit<Diagnostic, "file" | "line" | "col"> {
  segments: string[];
}

interface Explanation {
  message: string;
  hint?: string;
  /** Solo si el usuario debe actuar en una ruta distinta de la evaluada. */
  segments?: string[];
}

/** `at` es la ruta evaluada y `root` el schema completo. */
type Translator = (error: ErrorObject, at: string[], root: JsonObject) => Explanation;

const TYPE_NAMES: Readonly<Record<string, string>> = {
  string: "texto",
  number: "número",
  integer: "entero",
  boolean: "booleano (true/false)",
  object: "objeto",
  array: "lista",
  null: "vacío",
};

const typeName = (type: string): string => TYPE_NAMES[type] ?? type;

function jsonType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

const quotePath = (segments: string[]): string =>
  segments.length ? `\`${joinPath(segments)}\`` : "la raíz del archivo";

const descriptionAt = (root: JsonObject, segments: string[]): string | undefined =>
  schemaAt(root, segments)?.description as string | undefined;

const missingKey: Translator = (error, at, root) => {
  const missing = [...at, String(error.params.missingProperty)];
  return { message: `Falta la clave obligatoria \`${joinPath(missing)}\`.`, hint: descriptionAt(root, missing) };
};

const unknownKey: Translator = (error, at, root) => {
  const key = String(error.params.additionalProperty);
  const segments = [...at, key];
  const allowed = Object.keys((schemaAt(root, at)?.properties as JsonObject | undefined) ?? {});
  const guess = suggest(key, allowed);
  return {
    segments,
    message: `Clave desconocida \`${joinPath(segments)}\`.`,
    hint: `${guess ? `¿Quisiste decir \`${guess}\`? ` : ""}Claves permitidas en ${quotePath(at)}: ${allowed.join(", ")}.`,
  };
};

const valueNotAllowed: Translator = (error, at) => {
  const allowed = (error.params.allowedValues as Json[]).map(String);
  const guess = typeof error.data === "string" ? suggest(error.data, allowed) : undefined;
  return {
    message: `Valor no permitido en ${quotePath(at)}: ${formatValue(error.data)}.`,
    hint: `${guess ? `¿Quisiste decir "${guess}"? ` : ""}Valores permitidos: ${allowed.join(", ")}.`,
  };
};

const wrongType: Translator = (error, at) => {
  const expected = String(error.params.type);
  const received = jsonType(error.data);
  const needsQuotes = expected === "string" && (received === "number" || received === "boolean");
  return {
    message: `${quotePath(at)} debe ser ${typeName(expected)}; se recibió ${typeName(received)} (${formatValue(error.data)}).`,
    hint: needsQuotes ? `Escríbelo entre comillas: "${String(error.data)}".` : undefined,
  };
};

const wrongFormat: Translator = (error, at, root) => ({
  message: `${quotePath(at)} no tiene el formato esperado: ${formatValue(error.data)}.`,
  hint: descriptionAt(root, at) ?? `Formato: ${String(error.params.pattern)}`,
});

const outOfRange: Translator = (error, at) => ({
  message: `${quotePath(at)} debe ser ${String(error.params.comparison)} ${String(error.params.limit)}; se recibió ${formatValue(error.data)}.`,
});

/** En este schema `not` solo se usa para prohibir claves en un contexto (p. ej. branching.rules). */
const forbiddenKey: Translator = (error, at, root) => {
  const forbidden = (error.schema as JsonObject | undefined)?.required;
  const present = Object.keys(isPlainObject(error.data) ? error.data : {});
  const key = present.find((k) => Array.isArray(forbidden) && forbidden.includes(k));
  const segments = key === undefined ? at : [...at, key];
  return {
    segments,
    message: `${quotePath(segments)} no está permitido con esta configuración.`,
    hint: descriptionAt(root, segments),
  };
};

const genericError: Translator = (error, at) => ({
  message: `${quotePath(at)}: ${error.message ?? "valor no válido"}.`,
});

/** Para explicar otra palabra clave de JSON Schema basta con añadirla aquí. */
const TRANSLATORS: ReadonlyMap<string, Translator> = new Map([
  ["required", missingKey],
  ["additionalProperties", unknownKey],
  ["enum", valueNotAllowed],
  ["type", wrongType],
  ["pattern", wrongFormat],
  ["minimum", outOfRange],
  ["maximum", outOfRange],
  ["exclusiveMinimum", outOfRange],
  ["exclusiveMaximum", outOfRange],
  ["not", forbiddenKey],
]);

function translateError(error: ErrorObject, root: JsonObject): SchemaIssue {
  const at = pointerToSegments(error.instancePath);
  const translate = TRANSLATORS.get(error.keyword) ?? genericError;
  const { message, hint, segments = at } = translate(error, at, root);
  return {
    severity: "error",
    path: joinPath(segments),
    pointer: error.instancePath,
    keyword: error.keyword,
    message,
    hint,
    segments,
  };
}

/** Errores traducidos y sin repetidos, en el orden en que los reporta el validador. */
export function translateErrors(errors: readonly ErrorObject[], root: JsonObject): SchemaIssue[] {
  const unique = new Map<string, SchemaIssue>();
  for (const error of errors) {
    // "if" solo indica qué rama falló; el error útil es el de then/else.
    if (error.keyword === "if") continue;
    const issue = translateError(error, root);
    const key = `${issue.keyword}|${issue.path}|${issue.message}`;
    if (!unique.has(key)) unique.set(key, issue);
  }
  return [...unique.values()];
}
