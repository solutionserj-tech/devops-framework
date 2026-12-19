/** Motor de variables-scan.yml y environment-validation.yml (SDF-57, ADR 0016). */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { check, namesToCheck, type CheckInput, type Declared } from "../../../scripts/src/variables/check";
import { findReferences, referencesIn, type Reference } from "../../../scripts/src/variables/references";
import { expectFail, expectOk, MINIMAL, repoRoot, run } from "../resolver/helpers";

const WORKFLOW = `name: deploy
on: push
env:
  REGION: \${{ vars.AWS_REGION }}
jobs:
  build:
    if: vars.ENABLE_BUILD == 'true' && secrets.NPM_TOKEN != ''
    runs-on: ubuntu-latest
    steps:
      - run: |
          echo hola
          echo "\${{ secrets.NPM_TOKEN }} \${{ secrets.GITHUB_TOKEN }}"
      - uses: x/y@v1
        with:
          args: ["\${{ vars['QUOTED'] }}"]
      - uses: ./.github/workflows/secrets.yml # vars.NOT_AN_EXPRESSION
  prod:
    environment: production
    runs-on: ubuntu-latest
    steps:
      - run: echo \${{ secrets.DEPLOY_KEY }} \${{ vars.API_URL }}
  dynamic:
    environment:
      name: \${{ inputs.env }}
    runs-on: ubuntu-latest
    steps:
      - run: echo \${{ vars.DYNAMIC }}
`;

const refs = referencesIn(WORKFLOW, ".github/workflows/deploy.yml");
const short = (list: Reference[]) => list.map(({ kind, name, line, scope }) => `${kind}.${name}:${line}:${scope.type === "environment" ? scope.name : scope.type}`);

describe("referencias", () => {
  it("lee las expresiones y las condiciones, con su línea y el entorno del job", () => {
    expect(short(refs)).toEqual([
      "vars.AWS_REGION:4:repository",
      "vars.ENABLE_BUILD:7:repository",
      "secrets.NPM_TOKEN:7:repository",
      "secrets.NPM_TOKEN:12:repository",
      "vars.QUOTED:15:repository",
      "secrets.DEPLOY_KEY:21:production",
      "vars.API_URL:21:production",
      "vars.DYNAMIC:27:dynamic",
    ]);
  });

  it("ignora GITHUB_TOKEN, los comentarios, el texto fuera de expresiones y los YAML inválidos", () => {
    expect(refs.map((r) => r.name)).not.toContain("GITHUB_TOKEN");
    expect(refs.map((r) => r.name)).not.toContain("NOT_AN_EXPRESSION");
    expect(referencesIn("run: ${{ vars.X }}\n  : [", "x.yml")).toEqual([]);
  });
});

const DECLARED: Declared = {
  vars: ["AWS_REGION", "DECLARED_ONLY"],
  secrets: ["NPM_TOKEN"],
  environments: { production: { vars: ["API_URL"], secrets: ["DEPLOY_KEY"] } },
};
const presence = (entries: Record<string, boolean>) => new Map(Object.entries(entries));

function scan(overrides: Partial<CheckInput> = {}) {
  return check({ declared: DECLARED, references: refs, vars: presence({}), configFile: ".devops/config.yml", ...overrides });
}

describe("repositorio", () => {
  it("comprueba lo declarado y lo referenciado fuera de los entornos", () => {
    const input = { declared: DECLARED, references: refs, configFile: ".devops/config.yml" };
    expect(namesToCheck(input, "vars")).toEqual(["AWS_REGION", "DECLARED_ONLY", "ENABLE_BUILD", "QUOTED"]);
    expect(namesToCheck(input, "secrets")).toEqual(["NPM_TOKEN"]);
  });

  it("falla por cada variable que no existe e indica dónde se usa", () => {
    const { rows, findings } = scan({ vars: presence({ AWS_REGION: true, DECLARED_ONLY: false, ENABLE_BUILD: true, QUOTED: false }) });
    expect(rows.map((r) => `${r.kind}.${r.name}=${r.status}`)).toEqual([
      "secrets.NPM_TOKEN=unchecked",
      "vars.AWS_REGION=present",
      "vars.DECLARED_ONLY=missing",
      "vars.ENABLE_BUILD=present",
      "vars.QUOTED=missing",
    ]);
    const errors = findings.filter((f) => f.severity === "error");
    expect(errors).toEqual([
      expect.objectContaining({ file: ".devops/config.yml", line: undefined, message: expect.stringContaining("DECLARED_ONLY no existe") }),
      expect.objectContaining({ file: ".github/workflows/deploy.yml", line: 15, message: expect.stringContaining("vars.QUOTED se evalúa como texto vacío") }),
    ]);
  });

  it("sin check-secrets, los secretos quedan sin comprobar y avisa de los no declarados", () => {
    const undeclared = referencesIn("jobs:\n  a:\n    steps:\n      - run: ${{ secrets.OTHER }}\n", "w.yml");
    const { findings } = scan({ references: undeclared, declared: {} });
    expect(findings).toEqual([expect.objectContaining({ severity: "warning", line: 4, message: expect.stringContaining("secrets.OTHER no está declarado") })]);
  });

  it("con check-secrets, un secreto que falta es un error", () => {
    const { findings } = scan({ vars: presence({ AWS_REGION: true, DECLARED_ONLY: true, ENABLE_BUILD: true, QUOTED: true }), secrets: presence({ NPM_TOKEN: false }) });
    expect(findings.filter((f) => f.severity === "error")).toEqual([
      expect.objectContaining({ line: 7, message: expect.stringContaining("El secreto NPM_TOKEN no existe") }),
    ]);
  });

  it("avisa de los entornos sin declarar y de los que se eligen al ejecutar", () => {
    const warnings = scan({ declared: {} }).findings.filter((f) => f.severity === "warning").map((f) => f.message);
    expect(warnings).toEqual(
      expect.arrayContaining([expect.stringContaining("entorno production usan variables"), expect.stringContaining("elige su entorno al ejecutarse")]),
    );
  });

  it("exige la convención de nombres en todas las referencias", () => {
    const bad = referencesIn("jobs:\n  a:\n    environment: qa\n    steps:\n      - run: ${{ vars.api_url }} ${{ secrets['GITHUB_X'] }} ${{ vars.A-B }}\n", "w.yml");
    const errors = scan({ references: bad, declared: {} }).findings.filter((f) => f.severity === "error");
    expect(errors.map((f) => f.message)).toEqual([
      "vars.api_url no sigue la convención de nombres.",
      "secrets.GITHUB_X no sigue la convención de nombres.",
      "vars.A-B no sigue la convención de nombres.",
    ]);
  });
});

describe("entorno", () => {
  it("comprueba lo que el entorno declara y lo que usan sus jobs", () => {
    const input = { declared: DECLARED, references: refs, configFile: ".devops/config.yml", environment: "production" };
    expect(namesToCheck(input, "vars")).toEqual(["API_URL"]);
    expect(namesToCheck(input, "secrets")).toEqual(["DEPLOY_KEY"]);
    const { rows, findings } = scan({ environment: "production", vars: presence({ API_URL: true }), secrets: presence({ DEPLOY_KEY: false }) });
    expect(rows.map((r) => `${r.name}=${r.status}`)).toEqual(["DEPLOY_KEY=missing", "API_URL=present"]);
    expect(findings).toEqual([expect.objectContaining({ line: 21, hint: expect.stringContaining("Settings → Environments → production") })]);
  });

  it("falla si el entorno no está declarado, sin comprobar nada más", () => {
    const { rows, findings } = scan({ environment: "prod" });
    expect(rows).toEqual([]);
    expect(findings).toEqual([expect.objectContaining({ severity: "error", message: 'El entorno "prod" no está en variables.environments.', hint: "Entornos declarados: production." })]);
  });
});

describe("schema", () => {
  it("acepta la sección variables", () => {
    expectOk(run(`${MINIMAL}variables:\n  vars: [API_URL]\n  secrets: [NPM_TOKEN]\n  environments:\n    production: { vars: [API_URL], secrets: [DEPLOY_KEY] }\n`));
  });

  it.each(["api_url", "GITHUB_SHA", "A-B", "1ABC"])("rechaza el nombre %s", (name) => {
    expectFail(run(`${MINIMAL}variables:\n  vars: ["${name}"]\n`));
  });
});

describe("workflows reutilizables", () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "variables-reusable-"));
  const dir = path.join(workspace, ".github", "workflows");
  mkdirSync(dir, { recursive: true });
  const job = (expression: string) => `jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo \${{ ${expression} }}\n`;
  writeFileSync(path.join(dir, "shared.yml"), `on:\n  workflow_call:\n    secrets:\n      SHARED_TOKEN:\n${job("secrets.SHARED_TOKEN")}`);
  writeFileSync(path.join(dir, "local.yml"), `on: workflow_call\n${job("vars.LOCAL_URL")}`);
  writeFileSync(path.join(dir, "both.yml"), `on: [workflow_call, workflow_dispatch]\n${job("vars.BOTH_URL")}`);
  writeFileSync(
    path.join(dir, "ci.yml"),
    "on: push\njobs:\n  local:\n    uses: ./.github/workflows/local.yml\n  remote:\n    uses: org/repo/.github/workflows/shared.yml@v1\n",
  );
  const names = findReferences(workspace).map((ref) => ref.name);

  it("ignora los que solo llaman otros repositorios: sus vars y secrets son de quien llama", () => {
    expect(names).not.toContain("SHARED_TOKEN");
  });

  it("cuenta los que llama el propio repositorio y los que tienen otro disparador", () => {
    expect(names.sort()).toEqual(["BOTH_URL", "LOCAL_URL"]);
  });
});

describe("CLI", () => {
  const bundle = path.join(repoRoot, "scripts", "dist", "variables.cjs");
  const workspace = mkdtempSync(path.join(tmpdir(), "variables-"));
  mkdirSync(path.join(workspace, ".github", "workflows"), { recursive: true });
  writeFileSync(path.join(workspace, ".github", "workflows", "deploy.yml"), WORKFLOW);

  function cli(args: string[], env: Record<string, string>) {
    const dir = mkdtempSync(path.join(tmpdir(), "variables-out-"));
    const [outputs, summary] = [path.join(dir, "outputs"), path.join(dir, "summary")];
    writeFileSync(outputs, "");
    writeFileSync(summary, "");
    const result = spawnSync(process.execPath, [bundle, ...args, "--workspace", workspace], {
      encoding: "utf8",
      env: { ...process.env, CONFIG: JSON.stringify({ variables: DECLARED }), GITHUB_OUTPUT: outputs, GITHUB_STEP_SUMMARY: summary, ...env },
    });
    return { ...result, outputs: readFileSync(outputs, "utf8"), summary: readFileSync(summary, "utf8") };
  }

  it("plan da los nombres a comprobar", () => {
    const result = cli(["plan"], {});
    expect(result.status, result.stderr).toBe(0);
    expect(result.outputs).toBe('vars=["AWS_REGION","DECLARED_ONLY","ENABLE_BUILD","QUOTED"]\nsecrets=["NPM_TOKEN"]\n');
  });

  it("check falla si falta algo, con anotaciones y un resumen solo de nombres", () => {
    const result = cli(["check"], {
      VARS: '["AWS_REGION","DECLARED_ONLY","ENABLE_BUILD","QUOTED"]',
      VARS_PRESENT: '["true","true","true","false"]',
    });
    expect(result.status).toBe(1);
    expect(result.outputs).toBe("missing=1\n");
    expect(result.stdout).toContain("::error file=.github/workflows/deploy.yml,line=15,title=Variables::La variable QUOTED no existe");
    expect(result.summary).toContain("| vars | QUOTED | no | 1 | ❌ no existe |");
    expect(result.summary).toContain("| secrets | NPM_TOKEN | sí | 2 | — sin comprobar |");
  });

  it("check pasa en un entorno completo", () => {
    const result = cli(["check", "--environment", "production"], {
      VARS: '["API_URL"]',
      VARS_PRESENT: '["true"]',
      SECRETS: '["DEPLOY_KEY"]',
      SECRETS_PRESENT: '["true"]',
    });
    expect(result.status, result.stdout).toBe(0);
    expect(result.summary).toContain("✅ Variables del entorno production: correctas");
    expect(result.summary).not.toContain("sin comprobar");
  });

  it("plan falla con un entorno sin declarar", () => {
    expect(cli(["plan", "--environment", "prod"], {}).status).toBe(1);
  });

  it("rechaza una presencia que no corresponde a los nombres", () => {
    expect(cli(["check"], { VARS: '["A"]', VARS_PRESENT: "[]" }).status).toBe(2);
  });
});
