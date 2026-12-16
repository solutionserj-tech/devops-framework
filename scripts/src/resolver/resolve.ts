import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { LayeredConfig } from "./merge";
import { getAt, isPlainObject, splitPath } from "./paths";
import { describeRequirement, enforcePolicies, findViolations, loadPolicies, type PolicyViolation } from "./policies";
import { compileSchema, schemaAt, type SchemaValidator } from "./schema";
import { translateErrors, type SchemaIssue } from "./schema-messages";
import type { Diagnostic } from "../shared/diagnostics";
import type { Json, JsonObject, MatrixEntry, Source } from "./types";
import { parseYamlSource, type YamlSource } from "./yaml-source";

/**
 * Inputs de los workflows que participan en la precedencia (§05, §6.1) y la
 * clave de config.yml que sobrescriben. Un input vacío significa "no informado".
 */
export const INPUT_PATHS: Readonly<Record<string, string>> = {
  runtime: "runtime.language",
  "runtime-version": "runtime.version",
  "package-manager": "packageManager.name",
  "package-manager-version": "packageManager.version",
};

/** Gestores de paquetes válidos para cada runtime (§08.1). */
export const COMPATIBLE_PACKAGE_MANAGERS: Readonly<Record<string, readonly string[]>> = {
  node: ["npm", "pnpm", "yarn", "bun"],
  java: ["maven", "gradle"],
  python: ["pip", "poetry", "uv"],
  dotnet: ["nuget"],
  go: ["go-modules"],
  php: ["composer"],
  ruby: ["bundler"],
};

export interface ResolveOptions {
  /** Raíz del repositorio del framework (contiene configs/). */
  frameworkRoot: string;
  /** Contenido de .devops/config.yml del repositorio consumidor. */
  configText: string;
  /** Ruta de config.yml relativa al repositorio consumidor, para los mensajes. */
  configFile: string;
  /** Inputs del workflow por nombre (p. ej. { runtime: "node" }). */
  inputs?: Readonly<Record<string, string | undefined>>;
}

export type ResolveResult =
  | {
      ok: true;
      config: JsonObject;
      matrix: MatrixEntry[];
      sources: Record<string, Source>;
      warnings: Diagnostic[];
    }
  | { ok: false; errors: Diagnostic[]; warnings: Diagnostic[] };

const validatorCache = new Map<string, SchemaValidator>();

function loadValidator(frameworkRoot: string): SchemaValidator {
  const file = path.join(frameworkRoot, "configs", "schemas", "config.v1.schema.json");
  let v = validatorCache.get(file);
  if (!v) {
    v = compileSchema(JSON.parse(readFileSync(file, "utf8")) as JsonObject);
    validatorCache.set(file, v);
  }
  return v;
}

/** Defaults del framework: YAML opcional; si existe, debe ser un objeto. */
function loadDefaults(frameworkRoot: string, rel: string): YamlSource | undefined {
  const abs = path.join(frameworkRoot, rel);
  if (!existsSync(abs)) return undefined;
  const src = parseYamlSource(readFileSync(abs, "utf8"), rel);
  if (src.errors.length || (src.data !== null && src.data !== undefined && !isPlainObject(src.data))) {
    throw new Error(`Defaults inválidos en ${rel}: ${src.errors[0]?.message ?? "se esperaba un objeto YAML"}`);
  }
  return src;
}

function coerceInput(raw: string, schema: JsonObject | undefined): Json {
  const type = schema?.type;
  if (type === "boolean" && (raw === "true" || raw === "false")) return raw === "true";
  if ((type === "number" || type === "integer") && raw.trim() !== "" && !Number.isNaN(Number(raw))) return Number(raw);
  return raw;
}

export function resolve(options: ResolveOptions): ResolveResult {
  const { frameworkRoot, configText, configFile } = options;
  const warnings: Diagnostic[] = [];
  const validator = loadValidator(frameworkRoot);

  // 1. Leer y validar el config.yml del repositorio contra el schema.
  const configSrc = parseYamlSource(configText, configFile);
  if (configSrc.errors.length) return { ok: false, errors: configSrc.errors, warnings };
  const raw = configSrc.data;
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      warnings,
      errors: [
        {
          severity: "error",
          path: "",
          pointer: "",
          keyword: "type",
          message: raw === null || raw === undefined ? `${configFile} está vacío.` : `${configFile} debe ser un objeto YAML (clave: valor).`,
          hint: 'Como mínimo: version: "1.0" y project: { name, type }.',
          file: configFile,
          line: 1,
        },
      ],
    };
  }
  const policies = loadPolicies(frameworkRoot);
  if (!validator.validate(raw)) {
    const errors: Diagnostic[] = translateErrors(validator.validate.errors ?? [], validator.schema).map((i) => ({
      ...stripSegments(i),
      file: configFile,
      ...configSrc.locate(i.segments),
    }));
    // Reportar también las infracciones de política del archivo, para corregirlo todo en una pasada.
    for (const v of findViolations(raw, policies)) {
      errors.push({ ...policyIssue(v), file: configFile, ...configSrc.locate(splitPath(v.rule.path)) });
    }
    return { ok: false, errors, warnings };
  }

  // 2. Inputs explícitos: solo los informados (no vacíos).
  const inputErrors: Diagnostic[] = [];
  const inputValues: Array<{ name: string; path: string; value: Json }> = [];
  for (const [name, value] of Object.entries(options.inputs ?? {})) {
    if (value === undefined || value === "") continue;
    const target = INPUT_PATHS[name];
    if (!target) {
      inputErrors.push({
        severity: "error",
        path: "",
        pointer: "",
        keyword: "input",
        message: `Input desconocido \`${name}\`.`,
        hint: `Inputs que participan en la precedencia: ${Object.keys(INPUT_PATHS).join(", ")}.`,
      });
      continue;
    }
    inputValues.push({ name, path: target, value: coerceInput(value, schemaAt(validator.schema, splitPath(target))) });
  }
  if (inputErrors.length) return { ok: false, errors: inputErrors, warnings };

  // 3. Capas de precedencia (§05): organization < project-type < config.yml < inputs.
  //    Fase 2 (SDF-34) inserta aquí la capa del perfil.
  const yamlByFile = new Map<string, YamlSource>([[configFile, configSrc]]);
  const layered = new LayeredConfig();

  const org = loadDefaults(frameworkRoot, "configs/defaults/organization.yml");
  if (org && isPlainObject(org.data)) {
    layered.apply(org.data, { layer: "organization", file: org.file });
    yamlByFile.set(org.file, org);
  }
  const projectType = getAt(raw, ["project", "type"]);
  if (typeof projectType === "string") {
    const pt = loadDefaults(frameworkRoot, `configs/defaults/project-types/${projectType}.yml`);
    if (pt && isPlainObject(pt.data)) {
      layered.apply(pt.data, { layer: "project-type", file: pt.file });
      yamlByFile.set(pt.file, pt);
    }
  }
  layered.apply(raw, { layer: "config", file: configFile });
  for (const i of inputValues) layered.set(i.path, i.value, { layer: "input", input: i.name });

  // Ubica un diagnóstico según el origen del valor: línea en config.yml, input o archivo del framework.
  const place = (issue: Omit<Diagnostic, "file" | "line" | "col">, segments: string[]): Diagnostic => {
    const source = layered.sourceOf(segments.join("."));
    if (source?.layer === "config") return { ...issue, file: configFile, ...configSrc.locate(segments) };
    if (source?.layer === "input") {
      return { ...issue, hint: [issue.hint, `Valor aportado por el input \`${source.input}\` del workflow.`].filter(Boolean).join(" ") };
    }
    if (source?.file) {
      const pos = yamlByFile.get(source.file)?.locate(segments);
      const where = `${source.file}${pos ? `:${pos.line}` : ""}`;
      return { ...issue, hint: [issue.hint, `Valor aportado por el framework (${where}).`].filter(Boolean).join(" ") };
    }
    return issue;
  };

  // 4. Políticas obligatorias: no pueden debilitarse (ADR 0005).
  const errors: Diagnostic[] = [];
  for (const v of enforcePolicies(layered, policies)) {
    errors.push(place(policyIssue(v), splitPath(v.rule.path)));
  }

  // 5. La configuración resultante (con inputs y defaults) también debe cumplir el schema.
  if (!validator.validate(layered.value)) {
    for (const i of translateErrors(validator.validate.errors ?? [], validator.schema)) {
      errors.push(place(stripSegments(i), i.segments));
    }
  }

  // 6. Reglas semánticas que el schema no expresa.
  const language = getAt(layered.value, ["runtime", "language"]);
  const manager = getAt(layered.value, ["packageManager", "name"]);
  if (typeof language === "string" && typeof manager === "string") {
    const allowed = COMPATIBLE_PACKAGE_MANAGERS[language] ?? [];
    if (!allowed.includes(manager)) {
      errors.push(
        place(
          {
            severity: "error",
            path: "packageManager.name",
            pointer: "/packageManager/name",
            keyword: "compatibility",
            message: `El gestor de paquetes "${manager}" no es compatible con el runtime "${language}".`,
            hint: `Gestores válidos para ${language}: ${allowed.join(", ")}.`,
          },
          ["packageManager", "name"],
        ),
      );
    }
  }

  if (errors.length) return { ok: false, errors, warnings };

  // 7. Matrix de ejecución. Monorepo por paquete llega en la Fase 3 (SDF-43).
  const name = String(getAt(layered.value, ["project", "name"]));
  const structure = getAt(layered.value, ["project", "structure"]);
  if (structure === "monorepo") {
    warnings.push(
      place(
        {
          severity: "warning",
          path: "project.structure",
          pointer: "/project/structure",
          keyword: "capability",
          message: "La ejecución por paquete de monorepos aún no está disponible en esta versión del framework.",
          hint: "Se ejecutará como un único paquete en la raíz del repositorio.",
        },
        ["project", "structure"],
      ),
    );
  }
  const matrix: MatrixEntry[] = [{ name, path: "." }];

  return { ok: true, config: layered.value, matrix, sources: layered.sources(), warnings };
}

function policyIssue(v: PolicyViolation): Omit<Diagnostic, "file" | "line" | "col"> {
  return {
    severity: "error",
    path: v.rule.path,
    pointer: "/" + splitPath(v.rule.path).join("/"),
    keyword: "policy",
    message: `\`${v.rule.path}: ${JSON.stringify(v.received)}\` no está permitido por una política obligatoria.`,
    hint: `Valor permitido: ${describeRequirement(v.rule)}. Política: ${v.policy.file} (${v.policy.id}) — ${v.rule.reason}`,
  };
}

function stripSegments(issue: SchemaIssue): Omit<Diagnostic, "file" | "line" | "col"> {
  const { segments: _segments, ...rest } = issue;
  return rest;
}
