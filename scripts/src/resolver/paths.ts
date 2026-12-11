import type { Json, JsonObject } from "./types";

export function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function splitPath(path: string): string[] {
  return path === "" ? [] : path.split(".");
}

export function joinPath(segments: readonly string[]): string {
  return segments.join(".");
}

/** "/ci/tests/coverage" → ["ci", "tests", "coverage"] (RFC 6901). */
export function pointerToSegments(pointer: string): string[] {
  if (pointer === "") return [];
  return pointer
    .slice(1)
    .split("/")
    .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
}

export function getAt(root: Json | undefined, segments: readonly string[]): Json | undefined {
  let node: Json | undefined = root;
  for (const seg of segments) {
    if (isPlainObject(node)) node = node[seg];
    else if (Array.isArray(node)) node = node[Number(seg)];
    else return undefined;
  }
  return node;
}

export function setAt(root: JsonObject, segments: readonly string[], value: Json): void {
  let node: JsonObject = root;
  segments.forEach((seg, i) => {
    if (i === segments.length - 1) {
      node[seg] = value;
      return;
    }
    const next = node[seg];
    if (!isPlainObject(next)) node[seg] = {};
    node = node[seg] as JsonObject;
  });
}

export function deepEqual(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Representación corta de un valor para los mensajes de error. */
export function formatValue(value: unknown): string {
  if (typeof value === "string") return `"${value}"`;
  if (value === undefined) return "(sin valor)";
  return JSON.stringify(value);
}
