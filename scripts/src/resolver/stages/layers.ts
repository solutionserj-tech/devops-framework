/** Etapa 3: combinar las capas de precedencia (§05). */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { LayeredConfig } from "../merge";
import { getAt, isPlainObject } from "../paths";
import type { Layer } from "../types";
import { parseYamlSource, type YamlObject } from "../yaml-source";
import type { InputValue } from "./inputs";

export interface Layers {
  config: LayeredConfig;
  /** Archivo de cada capa, para ubicar los errores en su línea. */
  files: ReadonlyMap<Layer, YamlObject>;
}

/** Orden de menor a mayor prioridad: organization < project-type < config.yml < inputs. */
export function applyLayers(frameworkRoot: string, userConfig: YamlObject, inputs: readonly InputValue[]): Layers {
  // Fase 2 (SDF-34): el perfil se añade entre project-type y config.
  const sources: Array<[Layer, YamlObject | undefined]> = [
    ["organization", loadDefaults(frameworkRoot, "configs/defaults/organization.yml")],
    ["project-type", loadProjectTypeDefaults(frameworkRoot, userConfig)],
    ["config", userConfig],
  ];

  const config = new LayeredConfig();
  const files = new Map<Layer, YamlObject>();
  for (const [layer, source] of sources) {
    if (!source) continue;
    config.apply(source.data, { layer, file: source.file });
    files.set(layer, source);
  }
  for (const { name, path, value } of inputs) config.set(path, value, { layer: "input", input: name });

  return { config, files };
}

function loadProjectTypeDefaults(frameworkRoot: string, userConfig: YamlObject): YamlObject | undefined {
  const type = getAt(userConfig.data, ["project", "type"]);
  return typeof type === "string"
    ? loadDefaults(frameworkRoot, `configs/defaults/project-types/${type}.yml`)
    : undefined;
}

/** Defaults del framework: el archivo es opcional y puede estar vacío; si tiene contenido, debe ser un objeto. */
function loadDefaults(frameworkRoot: string, file: string): YamlObject | undefined {
  const fullPath = path.join(frameworkRoot, file);
  if (!existsSync(fullPath)) return undefined;

  const source = parseYamlSource(readFileSync(fullPath, "utf8"), file);
  const { data, errors } = source;
  if (errors.length) throw new Error(`Defaults inválidos en ${file}: ${errors[0]!.message}`);
  if (data === null || data === undefined) return undefined;
  if (!isPlainObject(data)) throw new Error(`Defaults inválidos en ${file}: se esperaba un objeto YAML`);
  return { ...source, data };
}
