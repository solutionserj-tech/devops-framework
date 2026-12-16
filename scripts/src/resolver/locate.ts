/** Ubica cada problema donde el usuario puede corregirlo: una línea, un input o un archivo del framework. */
import type { Diagnostic } from "../shared/diagnostics";
import { joinPath, splitPath } from "./paths";
import type { Layers } from "./stages/layers";
import type { YamlSource } from "./yaml-source";

/** Problema aún sin ubicar: `segments` es la ruta donde el usuario debe actuar. */
export interface Issue extends Omit<Diagnostic, "file" | "line" | "col"> {
  segments: string[];
}

/** Problema en una clave concreta de la configuración, p. ej. "packageManager.name". */
export function issueAt(path: string, fields: Pick<Issue, "severity" | "keyword" | "message" | "hint">): Issue {
  const segments = splitPath(path);
  return { ...fields, path, pointer: `/${segments.join("/")}`, segments };
}

/** Ubica el problema en un archivo del consumidor. */
export function locateInFile({ segments, ...issue }: Issue, source: YamlSource): Diagnostic {
  return { ...issue, file: source.file, ...source.locate(segments) };
}

/** Ubica el problema según la capa que aportó el valor. */
export function locateByOrigin(issue: Issue, { config, files }: Layers): Diagnostic {
  const { segments, ...diagnostic } = issue;
  const origin = config.sourceOf(joinPath(segments));
  const source = origin && files.get(origin.layer);

  if (origin?.layer === "config" && source) return locateInFile(issue, source);
  if (origin?.layer === "input") {
    return withNote(diagnostic, `Valor aportado por el input \`${origin.input}\` del workflow.`);
  }
  if (origin?.file) {
    const position = source?.locate(segments);
    const where = `${origin.file}${position ? `:${position.line}` : ""}`;
    return withNote(diagnostic, `Valor aportado por el framework (${where}).`);
  }
  return diagnostic;
}

function withNote(diagnostic: Diagnostic, note: string): Diagnostic {
  return { ...diagnostic, hint: diagnostic.hint ? `${diagnostic.hint} ${note}` : note };
}
