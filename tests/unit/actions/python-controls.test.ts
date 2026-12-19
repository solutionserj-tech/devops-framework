/** Comandos de python.sh (ADR 0012), sin ejecutarlos. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../resolver/helpers";

const script = path.join(repoRoot, ".github", "actions", "setup-project", "python.sh").split(path.sep).join("/");

const control = (manager: string, name: string) => {
  // El script termina en `exec`: se sustituye por un eco de sus argumentos.
  const stubs = `exec() { echo "$@"; }; source "${script}" ${manager} ${name}`;
  const { status, stdout } = spawnSync("bash", ["-c", stubs], { encoding: "utf8" });
  return { status, command: stdout.trim().split("\n").at(-1) };
};

describe.each([
  ["pip", "python"],
  ["uv", "uv run --no-sync python"],
])("%s", (manager, python) => {
  it.each([
    ["lint", "-m ruff check ."],
    ["test:unit", "-m pytest tests/unit"],
    ["test:integration", "-m pytest tests/integration"],
    ["test:e2e", "-m pytest tests/e2e"],
    ["coverage", "-m pytest tests/unit --cov --cov-report=term --cov-report=json:coverage/coverage.json --cov-report=xml:coverage/coverage.xml"],
  ])("%s", (name, expected) => {
    expect(control(manager, name)).toEqual({ status: 0, command: `${python} ${expected}` });
  });
});

it("cada gestor construye con su propio comando", () => {
  expect(control("pip", "build").command).toBe("python -m pip wheel --no-deps --wheel-dir dist .");
  expect(control("uv", "build").command).toBe("uv build --out-dir dist");
});

it("un control desconocido falla", () => {
  const run = control("pip", "deploy");
  expect(run.status).toBe(1);
  expect(run.command).toContain("Control desconocido: deploy");
});
