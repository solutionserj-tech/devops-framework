/**
 * Manifiestos de adapters (§08.1, SDF-26): adapters/<categoría>/<nombre>/adapter.yml.
 * El formato está documentado en adapters/README.md.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";

export const TASKS = ["lint", "test:unit", "test:integration", "test:e2e", "coverage", "build"] as const;
export type Task = (typeof TASKS)[number];

export interface RuntimeAdapter {
  schema: 1;
  name: string;
  kind: "runtime";
  setup: string;
  "default-version": string;
  "version-files": string[];
  coverage?: {
    format: "istanbul-json-summary";
    report: string;
    metric: "lines" | "statements" | "functions" | "branches";
    hint?: string;
  };
}

export interface PackageManagerAdapter {
  schema: 1;
  name: string;
  kind: "package-manager";
  runtime: string;
  "default-version": string;
  "manifest-file": string;
  lockfile: string;
  setup: string;
  install: string;
  "run-script": string;
  cache?: { "path-command": string; "key-files": string[] };
  scripts: Record<Task, string>;
}

/** Error de un manifiesto del framework (fallo interno, no del consumidor). */
export class AdapterError extends Error {}

/** Adapter que el consumidor pidió pero el framework aún no implementa. */
export class MissingAdapterError extends Error {
  constructor(
    readonly category: string,
    readonly adapterName: string,
    readonly available: string[],
  ) {
    super(`No hay adapter de ${category} para \`${adapterName}\`.`);
  }
}

const CATEGORY_DIR = { runtime: "runtimes", "package-manager": "package-managers" } as const;
const CATEGORY_LABEL = { runtime: "runtime", "package-manager": "gestor de paquetes" } as const;

function listAdapters(frameworkRoot: string, kind: keyof typeof CATEGORY_DIR): string[] {
  const dir = path.join(frameworkRoot, "adapters", CATEGORY_DIR[kind]);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(path.join(dir, e.name, "adapter.yml")))
    .map((e) => e.name)
    .sort();
}

function load(frameworkRoot: string, kind: keyof typeof CATEGORY_DIR, name: string): Record<string, unknown> {
  const file = path.join(frameworkRoot, "adapters", CATEGORY_DIR[kind], name, "adapter.yml");
  if (!/^[a-z0-9-]+$/.test(name) || !existsSync(file)) {
    throw new MissingAdapterError(CATEGORY_LABEL[kind], name, listAdapters(frameworkRoot, kind));
  }
  const data = parse(readFileSync(file, "utf8"));
  const rel = path.relative(frameworkRoot, file).split(path.sep).join("/");
  const fail = (msg: string): never => {
    throw new AdapterError(`${rel}: ${msg}`);
  };
  if (typeof data !== "object" || data === null) fail("el manifiesto debe ser un objeto.");
  if (data.schema !== 1) fail("`schema` debe ser 1.");
  if (data.kind !== kind) fail(`\`kind\` debe ser "${kind}".`);
  if (data.name !== name) fail(`\`name\` debe coincidir con la carpeta ("${name}").`);
  return data as Record<string, unknown>;
}

function requireStrings(data: Record<string, unknown>, keys: string[], where: string) {
  for (const key of keys) {
    if (typeof data[key] !== "string" || data[key] === "") {
      throw new AdapterError(`${where}: falta \`${key}\` (texto).`);
    }
  }
}

export function loadRuntime(frameworkRoot: string, name: string): RuntimeAdapter {
  const data = load(frameworkRoot, "runtime", name);
  requireStrings(data, ["setup", "default-version"], `adapters/runtimes/${name}`);
  if (!Array.isArray(data["version-files"])) data["version-files"] = [];
  return data as unknown as RuntimeAdapter;
}

export function loadPackageManager(frameworkRoot: string, name: string): PackageManagerAdapter {
  const data = load(frameworkRoot, "package-manager", name);
  const where = `adapters/package-managers/${name}`;
  requireStrings(data, ["runtime", "default-version", "manifest-file", "lockfile", "setup", "install", "run-script"], where);
  const scripts = data.scripts as Record<string, unknown> | undefined;
  for (const task of TASKS) {
    if (typeof scripts?.[task] !== "string") throw new AdapterError(`${where}: falta \`scripts.${task}\`.`);
  }
  return data as unknown as PackageManagerAdapter;
}
