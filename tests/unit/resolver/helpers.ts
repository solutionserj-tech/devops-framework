import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolve, type ResolveResult } from "../../../scripts/src/resolver/resolve";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** Ref esperado en las referencias internas: main en el código fuente, el tag en el commit de release. */
export const frameworkRef = process.env.FRAMEWORK_REF || "main";

export function run(configText: string, inputs: Record<string, string> = {}, frameworkRoot = repoRoot, projectRoot = repoRoot): ResolveResult {
  return resolve({ frameworkRoot, projectRoot, configText, configFile: ".devops/config.yml", inputs });
}

export function expectOk(result: ResolveResult) {
  if (!result.ok) throw new Error("Se esperaba éxito:\n" + JSON.stringify(result.errors, null, 2));
  return result;
}

export function expectFail(result: ResolveResult) {
  if (result.ok) throw new Error("Se esperaba fallo, pero la configuración se resolvió.");
  return result;
}

/** Framework temporal con configs/ y los workflows, para probar políticas o defaults alternativos. */
export function tempFramework(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "devops-fw-"));
  for (const dir of ["configs", path.join(".github", "workflows")]) {
    cpSync(path.join(repoRoot, dir), path.join(root, dir), { recursive: true });
  }
  for (const [rel, content] of Object.entries(files)) writeFileSync(path.join(root, rel), content);
  return root;
}

export const MINIMAL = `version: "1.0"
project:
  name: node-api
  type: backend
`;
