/** Etapa 7: unidades que ejecutará el workflow (§08.1). */
import { issueAt, type Issue } from "../locate";
import { getAt } from "../paths";
import type { JsonObject, MatrixEntry } from "../types";
import { findPackages, readWorkspacePatterns } from "../workspace";

/** Límite de GitHub Actions para una matrix. */
const MAX_UNITS = 256;

export interface Matrix {
  units: MatrixEntry[];
  issues: Issue[];
}

/** Una unidad por paquete en un monorepo; en otro caso, la raíz del proyecto. */
export function buildMatrix(config: JsonObject, projectRoot: string): Matrix {
  const declared = getAt(config, ["project", "packages"]) as string[] | undefined;

  if (getAt(config, ["project", "structure"]) !== "monorepo") {
    if (declared) return invalid("project.packages", "`project.packages` solo se aplica a monorepos.", "Añade `structure: monorepo` en `project`, o quita `packages`.");
    return { units: [{ name: String(getAt(config, ["project", "name"])), path: "." }], issues: [] };
  }

  const unmatched = (declared ?? []).filter((pattern) => !pattern.startsWith("!") && !findPackages(projectRoot, [pattern]).length);
  if (unmatched.length) {
    return invalid(
      "project.packages",
      `Ningún paquete coincide con ${unmatched.map((pattern) => `\`${pattern}\``).join(", ")}.`,
      "Usa rutas o patrones relativos a la raíz del proyecto, p. ej. `packages/*`. Cada paquete necesita su package.json, pyproject.toml, requirements.txt o pom.xml.",
    );
  }

  const packages = findPackages(projectRoot, declared ?? readWorkspacePatterns(projectRoot));
  if (!packages.length) {
    return invalid(
      declared ? "project.packages" : "project.structure",
      "No se encontró ningún paquete en el monorepo.",
      "Decláralos en pnpm-workspace.yaml, en `workspaces` de package.json o en `project.packages`.",
    );
  }
  if (packages.length > MAX_UNITS) {
    return invalid(
      declared ? "project.packages" : "project.structure",
      `El monorepo tiene ${packages.length} paquetes y GitHub Actions admite ${MAX_UNITS} por matrix.`,
      "Reduce la lista con `project.packages`.",
    );
  }
  return { units: packages.map((dir) => ({ name: dir, path: dir })), issues: [] };
}

function invalid(path: string, message: string, hint: string): Matrix {
  return { units: [], issues: [issueAt(path, { severity: "error", keyword: "packages", message, hint })] };
}
