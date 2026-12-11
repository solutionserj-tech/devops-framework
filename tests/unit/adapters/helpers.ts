import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Context, ResolvedConfig } from "../../../scripts/src/adapters/plan";
import { repoRoot } from "../resolver/helpers";

export const fixtureProject = path.join(repoRoot, "tests", "fixtures", "projects", "node-pnpm");

export const NODE_PNPM: ResolvedConfig = {
  runtime: { language: "node" },
  packageManager: { name: "pnpm" },
  ci: { tests: { coverage: { threshold: 80 } } },
};

/**
 * Copia el proyecto fixture a un directorio temporal. `files` añade o sobrescribe
 * archivos; un valor null los borra.
 */
export function project(files: Record<string, string | null> = {}): string {
  const dir = mkdtempSync(path.join(tmpdir(), "project-"));
  cpSync(fixtureProject, dir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    if (content === null) rmSync(full, { force: true });
    else {
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, content);
    }
  }
  return dir;
}

export function ctx(workspace: string, config: ResolvedConfig = NODE_PNPM, workingDirectory = "."): Context {
  return { frameworkRoot: repoRoot, workspace, workingDirectory, config };
}

/**
 * Framework temporal con el adapter de pnpm cambiado por comandos que no
 * necesitan red ni pnpm: install y setup son no-ops y run-script usa npm.
 */
export function offlineFramework(): string {
  const root = mkdtempSync(path.join(tmpdir(), "devops-fw-"));
  cpSync(path.join(repoRoot, "adapters"), path.join(root, "adapters"), { recursive: true });
  writeFileSync(
    path.join(root, "adapters", "package-managers", "pnpm", "adapter.yml"),
    `schema: 1
name: pnpm
kind: package-manager
runtime: node
default-version: "10"
manifest-file: package.json
lockfile: pnpm-lock.yaml
setup: node -e "console.log('setup pnpm@{version}')"
install: node -e "console.log('install ok')"
run-script: npm run --silent {script}
cache:
  path-command: node -e "console.log('/tmp/pnpm-store')"
  key-files: [pnpm-lock.yaml]
scripts:
  lint: lint
  test:unit: test:unit
  test:integration: test:integration
  test:e2e: test:e2e
  coverage: coverage
  build: build
`,
  );
  return root;
}
