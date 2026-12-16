/** Etapa 3: combinar las capas de precedencia (§05). */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { LayeredConfig } from "../merge";
import { getAt, isPlainObject, splitPath } from "../paths";
import type { Layer } from "../types";
import { parseYamlSource, type YamlObject } from "../yaml-source";
import type { InputValue } from "./inputs";

export interface Layers {
  config: LayeredConfig;
  /** Archivo de cada capa, para ubicar los errores en su línea. */
  files: ReadonlyMap<Layer, YamlObject>;
}

/** Orden de menor a mayor prioridad: organization < project-type < perfil < config.yml < inputs. */
export function applyLayers(frameworkRoot: string, userConfig: YamlObject, inputs: readonly InputValue[]): Layers {
  const organization = loadDefaults(frameworkRoot, "organization");
  const projectType = loadDefaults(frameworkRoot, `project-types/${textAt(userConfig, "project.type")}`);
  // El perfil se elige con la misma precedencia que cualquier otro valor.
  const profileName = [userConfig, projectType, organization].map((source) => textAt(source, "framework.profile")).find(Boolean);

  const sources: Array<[Layer, YamlObject | undefined]> = [
    ["organization", organization],
    ["project-type", projectType],
    ["profile", loadDefaults(frameworkRoot, `profiles/${profileName}`)],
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

function textAt(source: YamlObject | undefined, key: string): string | undefined {
  const value = getAt(source?.data, splitPath(key));
  return typeof value === "string" ? value : undefined;
}

/** Archivo de configs/defaults. Es opcional y puede estar vacío; si tiene contenido, debe ser un objeto. */
function loadDefaults(frameworkRoot: string, name: string): YamlObject | undefined {
  const file = `configs/defaults/${name}.yml`;
  const fullPath = path.join(frameworkRoot, file);
  if (!existsSync(fullPath)) return undefined;

  const source = parseYamlSource(readFileSync(fullPath, "utf8"), file);
  const { data, errors } = source;
  if (errors.length) throw new Error(`Defaults inválidos en ${file}: ${errors[0]!.message}`);
  if (data === null || data === undefined) return undefined;
  if (!isPlainObject(data)) throw new Error(`Defaults inválidos en ${file}: se esperaba un objeto YAML`);
  return { ...source, data };
}
