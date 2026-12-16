import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Context, ResolvedConfig } from "../../../scripts/src/adapters/plan";
import { repoRoot } from "../resolver/helpers";

export { fixtureProject, project } from "../actions/helpers";

export const NODE_PNPM: ResolvedConfig = {
  runtime: { language: "node" },
  packageManager: { name: "pnpm" },
  ci: { tests: { coverage: { threshold: 80 } } },
};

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
