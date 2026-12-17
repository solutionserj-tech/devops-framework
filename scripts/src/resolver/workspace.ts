/** Paquetes de un monorepo: los patrones que los declaran y las carpetas que coinciden. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { globSync } from "tinyglobby";
import { parse } from "yaml";
import { isPlainObject } from "./paths";

/** Archivos que identifican una carpeta como paquete de los runtimes disponibles. */
const MANIFESTS = ["package.json", "pom.xml", "pyproject.toml", "requirements.txt", "requirements-dev.txt"];

/** Dónde declara sus paquetes cada gestor, por orden de preferencia. */
const WORKSPACE_FILES: readonly { file: string; packagesOf: (content: unknown) => unknown }[] = [
  { file: "pnpm-workspace.yaml", packagesOf: (content) => isPlainObject(content) && content.packages },
  { file: "package.json", packagesOf: (content) => isPlainObject(content) && workspacesOf(content.workspaces) },
];

/** Patrones del workspace de pnpm o npm en `root`, o vacío si no hay ninguno. */
export function readWorkspacePatterns(root: string): string[] {
  for (const { file, packagesOf } of WORKSPACE_FILES) {
    const fullPath = path.join(root, file);
    if (!existsSync(fullPath)) continue;
    const patterns = packagesOf(parseFile(fullPath)); // JSON es un subconjunto de YAML
    if (Array.isArray(patterns) && patterns.length) return patterns.map(String);
  }
  return [];
}

/** Carpetas con manifiesto que coinciden con los patrones, relativas a `root` y en orden alfabético. */
export function findPackages(root: string, patterns: readonly string[]): string[] {
  const manifests = globSync(patterns.map(toManifestPattern), { cwd: root, ignore: ["**/node_modules/**"], expandDirectories: false });
  const packages = new Set(manifests.map((file) => path.posix.dirname(file)));
  return [...packages].filter((dir) => !dir.startsWith("..")).sort();
}

/** "packages/*" → "packages/*\/{package.json,…}"; conserva la negación inicial. */
function toManifestPattern(pattern: string): string {
  const [, negation = "", dir = ""] = /^(!?)(?:\.\/)?(.*?)\/*$/.exec(pattern) ?? [];
  const manifest = `{${MANIFESTS.join(",")}}`;
  return negation + (dir === "." || dir === "" ? manifest : `${dir}/${manifest}`);
}

/** npm admite la lista directamente; Yarn también { packages: [...] }. */
const workspacesOf = (workspaces: unknown): unknown => (isPlainObject(workspaces) ? workspaces.packages : workspaces);

function parseFile(file: string): unknown {
  try {
    return parse(readFileSync(file, "utf8"));
  } catch {
    return undefined; // Su gestor de paquetes dará un error más preciso.
  }
}
