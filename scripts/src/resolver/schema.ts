import Ajv2020, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020";
import { formatValue, isPlainObject, joinPath, pointerToSegments } from "./paths";
import type { Diagnostic } from "../shared/diagnostics";
import type { Json, JsonObject } from "./types";

export interface SchemaValidator {
  schema: JsonObject;
  validate: ValidateFunction;
}

export function compileSchema(schema: JsonObject): SchemaValidator {
  const ajv = new Ajv2020({ allErrors: true, strict: true, verbose: true });
  return { schema, validate: ajv.compile(schema) };
}

/** Subschema que describe la ruta indicada (sigue properties, items y $ref locales). */
export function schemaAt(root: JsonObject, segments: readonly string[]): JsonObject | undefined {
  const deref = (node: Json | undefined): JsonObject | undefined => {
    if (!isPlainObject(node)) return undefined;
    const ref = node.$ref;
    if (typeof ref === "string" && ref.startsWith("#/")) {
      return deref(ref.slice(2).split("/").reduce<Json | undefined>((n, k) => (isPlainObject(n) ? n[k] : undefined), root));
    }
    return node;
  };
  let node = deref(root);
  for (const seg of segments) {
    if (!node) return undefined;
    const props = node.properties;
    if (isPlainObject(props) && seg in props) node = deref(props[seg]);
    else if (/^\d+$/.test(seg) && node.items !== undefined) node = deref(node.items);
    else return undefined;
  }
  return node;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

/** Sugerencia "¿quisiste decir…?" si hay un candidato suficientemente parecido. */
export function suggest(value: string, candidates: readonly string[]): string | undefined {
  let best: { c: string; d: number } | undefined;
  for (const c of candidates) {
    const d = levenshtein(value.toLowerCase(), c.toLowerCase());
    if (!best || d < best.d) best = { c, d };
  }
  return best && best.d <= Math.max(2, Math.floor(best.c.length / 3)) ? best.c : undefined;
}

const typeNames: Record<string, string> = {
  string: "texto",
  number: "número",
  integer: "entero",
  boolean: "booleano (true/false)",
  object: "objeto",
  array: "lista",
  null: "vacío",
};

function jsonType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

/**
 * Diagnóstico sin ubicación: `segments` es la ruta donde el usuario debe actuar.
 * La ubicación (archivo/línea) la añade quien conoce el origen del valor.
 */
export interface SchemaIssue extends Omit<Diagnostic, "file" | "line" | "col"> {
  segments: string[];
}

export function translateErrors(errors: readonly ErrorObject[], root: JsonObject): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  const seen = new Set<string>();

  for (const e of errors) {
    // "if" solo indica qué rama falló; el error útil es el de then/else.
    if (e.keyword === "if") continue;

    const base = pointerToSegments(e.instancePath);
    let segments = base;
    let message: string;
    let hint: string | undefined;
    const at = (segs: string[]) => (segs.length ? `\`${joinPath(segs)}\`` : "la raíz del archivo");

    switch (e.keyword) {
      case "required": {
        const missing = String(e.params.missingProperty);
        segments = base;
        message = `Falta la clave obligatoria \`${joinPath([...base, missing])}\`.`;
        hint = schemaAt(root, [...base, missing])?.description as string | undefined;
        break;
      }
      case "additionalProperties": {
        const extra = String(e.params.additionalProperty);
        segments = [...base, extra];
        const allowed = Object.keys((schemaAt(root, base)?.properties as JsonObject | undefined) ?? {});
        const guess = suggest(extra, allowed);
        message = `Clave desconocida \`${joinPath(segments)}\`.`;
        hint = `${guess ? `¿Quisiste decir \`${guess}\`? ` : ""}Claves permitidas en ${at(base)}: ${allowed.join(", ")}.`;
        break;
      }
      case "enum": {
        const allowed = (e.params.allowedValues as Json[]).map(String);
        const guess = typeof e.data === "string" ? suggest(e.data, allowed) : undefined;
        message = `Valor no permitido en ${at(base)}: ${formatValue(e.data)}.`;
        hint = `${guess ? `¿Quisiste decir "${guess}"? ` : ""}Valores permitidos: ${allowed.join(", ")}.`;
        break;
      }
      case "type": {
        const expected = String(e.params.type);
        const received = jsonType(e.data);
        message = `${at(base)} debe ser ${typeNames[expected] ?? expected}; se recibió ${typeNames[received] ?? received} (${formatValue(e.data)}).`;
        if (expected === "string" && (received === "number" || received === "boolean")) {
          hint = `Escríbelo entre comillas: "${String(e.data)}".`;
        }
        break;
      }
      case "pattern": {
        message = `${at(base)} no tiene el formato esperado: ${formatValue(e.data)}.`;
        hint = (schemaAt(root, base)?.description as string | undefined) ?? `Formato: ${String(e.params.pattern)}`;
        break;
      }
      case "minimum":
      case "maximum":
      case "exclusiveMinimum":
      case "exclusiveMaximum": {
        message = `${at(base)} debe ser ${String(e.params.comparison)} ${String(e.params.limit)}; se recibió ${formatValue(e.data)}.`;
        break;
      }
      case "not": {
        // En este schema `not` solo se usa para prohibir claves en un contexto (p. ej. branching.rules).
        const forbidden = Object.keys(isPlainObject(e.data) ? e.data : {}).filter((k) => {
          const notSchema = (e.schema as JsonObject | undefined)?.required;
          return Array.isArray(notSchema) && notSchema.includes(k);
        });
        segments = forbidden.length ? [...base, forbidden[0]!] : base;
        message = `${at(segments)} no está permitido con esta configuración.`;
        hint = schemaAt(root, segments)?.description as string | undefined;
        break;
      }
      default:
        message = `${at(base)}: ${e.message ?? "valor no válido"}.`;
    }

    const key = `${e.keyword}|${joinPath(segments)}|${message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({
      severity: "error",
      path: joinPath(segments),
      pointer: e.instancePath,
      keyword: e.keyword,
      message,
      hint,
      segments,
    });
  }
  return issues;
}
