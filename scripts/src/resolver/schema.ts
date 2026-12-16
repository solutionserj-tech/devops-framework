import Ajv2020, { type ValidateFunction } from "ajv/dist/2020";
import { isPlainObject } from "./paths";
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
