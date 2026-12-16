import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parse } from "yaml";
import { repoRoot } from "../resolver/helpers";

const fixtures = path.join(repoRoot, "tests", "fixtures", "projects");

/**
 * Copia un proyecto fixture a un directorio temporal. `files` añade o sobrescribe
 * archivos; un valor null los borra.
 */
export function project(files: Record<string, string | null> = {}, fixture = "node-pnpm"): string {
  const dir = mkdtempSync(path.join(tmpdir(), "project-"));
  cpSync(path.join(fixtures, fixture), dir, { recursive: true });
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

export interface StepRun {
  status: number | null;
  stdout: string;
  stderr: string;
  outputs: Record<string, string>;
  summary: string;
}

/** Ejecuta con bash un paso `run` de una Composite Action, como lo haría el runner, en `cwd`. */
export function runStep(actionName: string, stepName: string, cwd: string, env: Record<string, string>): StepRun {
  const actionDir = path.join(repoRoot, ".github", "actions", actionName);
  const { runs } = parse(readFileSync(path.join(actionDir, "action.yml"), "utf8"));
  const step = runs.steps.find((s: { name?: string }) => s.name === stepName);

  const runner = mkdtempSync(path.join(tmpdir(), "runner-"));
  const file = (name: string) => path.join(runner, name);
  const read = (name: string) => (existsSync(file(name)) ? readFileSync(file(name), "utf8") : "");
  writeFileSync(file("step.sh"), step.run);

  const { status, stdout, stderr } = spawnSync("bash", [posix(file("step.sh"))], {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      ACTION_PATH: posix(actionDir),
      GITHUB_OUTPUT: posix(file("output")),
      GITHUB_STEP_SUMMARY: file("summary"),
      ...env,
    },
  });
  const lines = read("output").split("\n").filter(Boolean);
  const outputs = Object.fromEntries(lines.map((line) => line.split(/=(.*)/s).slice(0, 2)));
  return { status, stdout, stderr, outputs, summary: read("summary") };
}

const posix = (file: string) => file.split(path.sep).join("/");
