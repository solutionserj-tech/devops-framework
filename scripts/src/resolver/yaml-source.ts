import { LineCounter, isMap, isScalar, isSeq, parseDocument, type Node } from "yaml";
import { errorDiagnostic, type Diagnostic } from "../shared/diagnostics";
import type { Json, JsonObject } from "./types";

export interface Position {
  line: number;
  col: number;
}

/** Documento YAML con su contenido y la capacidad de ubicar una clave en el texto. */
export interface YamlSource {
  file: string;
  data: Json | undefined;
  errors: Diagnostic[];
  /**
   * Devuelve la posición de la clave más profunda existente en la ruta.
   * Si la ruta no existe completa, devuelve la del último ancestro encontrado,
   * que es donde el usuario debe añadir o corregir la clave.
   */
  locate(segments: readonly string[]): Position | undefined;
}

/** Documento cuyo contenido ya se comprobó que es un objeto. */
export type YamlObject = YamlSource & { data: JsonObject };

export function parseYamlSource(text: string, file: string): YamlSource {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, uniqueKeys: true });

  const errors: Diagnostic[] = doc.errors.map((e) => {
    const pos = e.linePos?.[0];
    return errorDiagnostic({
      keyword: "yaml",
      message: `YAML inválido: ${e.message.split("\n")[0]}`,
      hint: "Revisa la indentación (solo espacios), los dos puntos tras cada clave y las comillas.",
      file,
      line: pos?.line,
      col: pos?.col,
    });
  });

  const toPosition = (offset: number | undefined): Position | undefined =>
    offset === undefined ? undefined : lineCounter.linePos(offset);

  const locate = (segments: readonly string[]): Position | undefined => {
    let node: unknown = doc.contents;
    let offset = (node as Node | null)?.range?.[0];
    for (const seg of segments) {
      if (isMap(node)) {
        const pair = node.items.find((p) => isScalar(p.key) && String(p.key.value) === seg);
        if (!pair) break;
        offset = (pair.key as Node).range?.[0] ?? offset;
        node = pair.value;
      } else if (isSeq(node)) {
        const item = node.items[Number(seg)] as Node | undefined;
        if (!item) break;
        offset = item.range?.[0] ?? offset;
        node = item;
      } else {
        break;
      }
    }
    return toPosition(offset);
  };

  const data = errors.length === 0 ? (doc.toJS() as Json | undefined) : undefined;
  return { file, data, errors, locate };
}
