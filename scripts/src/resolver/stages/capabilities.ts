/** Etapa 8: capacidades activas que esta versión del framework todavía no incluye. */
import { existsSync } from "node:fs";
import path from "node:path";
import { issueAt, type Issue } from "../locate";
import { getAt, isPlainObject } from "../paths";
import type { JsonObject } from "../types";

/** Se avisa sin fallar: los perfiles ya declaran capacidades que llegan en fases posteriores. */
export function findUnavailableCapabilities(config: JsonObject, frameworkRoot: string): Issue[] {
  const workflows = getAt(config, ["workflows"]);
  if (!isPlainObject(workflows)) return [];

  const [first, ...others] = Object.keys(workflows).filter((name) => workflows[name] === true && !isAvailable(name, frameworkRoot));
  if (!first) return [];
  return [
    issueAt(`workflows.${first}`, {
      severity: "warning",
      keyword: "capability",
      message: `Capacidades aún no disponibles en esta versión del framework: ${[first, ...others].join(", ")}.`,
      hint: "Están activas en la configuración, pero no se ejecuta nada para ellas. Llegarán en próximas versiones.",
    }),
  ];
}

/** Cada capacidad es un punto de entrada del catálogo (§03): existe si existe su workflow central. */
function isAvailable(capability: string, frameworkRoot: string): boolean {
  return existsSync(path.join(frameworkRoot, ".github", "workflows", `${capability}.yml`));
}
