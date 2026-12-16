/** Etapa 7: unidades que ejecutará el workflow. */
import { issueAt, type Issue } from "../locate";
import { getAt } from "../paths";
import type { JsonObject, MatrixEntry } from "../types";

/** Una sola unidad: la matrix por paquete de los monorepos llega en la Fase 3 (SDF-43). */
export function buildMatrix(config: JsonObject): MatrixEntry[] {
  return [{ name: String(getAt(config, ["project", "name"])), path: "." }];
}

export function findMatrixWarnings(config: JsonObject): Issue[] {
  if (getAt(config, ["project", "structure"]) !== "monorepo") return [];
  return [
    issueAt("project.structure", {
      severity: "warning",
      keyword: "capability",
      message: "La ejecución por paquete de monorepos aún no está disponible en esta versión del framework.",
      hint: "Se ejecutará como un único paquete en la raíz del repositorio.",
    }),
  ];
}
