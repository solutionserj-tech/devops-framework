/**
 * Plantillas de consumidor por perfil (SDF-29, SDF-37): completas, idénticas a los
 * ejemplos de §6 salvo ORG (regla 0.5 del plan), compatibles con el contrato del
 * workflow central y sin triggers duplicados ni ejecuciones circulares (§4, §11).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { expectOk, repoRoot, run } from "../resolver/helpers";

const ORG = "solutionserj-tech";
const TEMPLATES = path.join("docs", "consumer-templates");
const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
const exists = (...p: string[]) => existsSync(path.join(repoRoot, ...p));
const list = (...p: string[]) => (exists(...p) ? readdirSync(path.join(repoRoot, ...p)) : []);
/** Quita los comentarios de cabecera del fixture literal. */
const body = (text: string) => text.replace(/^(#.*\n)+/, "");

/** Ejemplos literales del §6 por workflow central. */
const LITERALS: Record<string, string> = { ci: "section-06-1-ci.yml", security: "section-06-2-security.yml" };

/** Capacidades que ejecuta otro workflow de la plantilla: llamarlas aparte las ejecutaría dos veces (§11). */
const INCLUDED_IN: Record<string, string> = { "iac-scan": "security" };

/** Tabla del §11: eventos que cada workflow debe tener y los que además puede tener. */
const TRIGGERS: Record<string, { required: string[]; optional: string[] }> = {
  ci: { required: ["pull_request", "push"], optional: ["release", "workflow_dispatch"] },
  security: { required: ["pull_request", "push", "schedule"], optional: ["release", "workflow_dispatch"] },
  "code-quality": { required: ["pull_request", "push"], optional: ["release", "workflow_dispatch"] },
  "variables-scan": { required: ["pull_request", "push"], optional: ["schedule", "workflow_dispatch"] },
};

/** Plantillas de capacidades que ningún perfil activa: el repositorio las añade si quiere. */
const EXTRAS = "extras";

interface Job {
  uses: string;
  with?: Record<string, unknown>;
}
interface Workflow {
  name: string;
  on: Record<string, { branches?: string[]; workflows?: string[] } | null>;
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
}
interface Template {
  file: string;
  text: string;
  workflow: Workflow;
}

const central = (job: Job) => /^[^@]+\/\.github\/workflows\/([^@]+)\.yml@v\d+$/.exec(job.uses)?.[1];
const calls = ({ workflow }: Template) => Object.values(workflow.jobs).map(central);

const profiles = list("configs", "defaults", "profiles").map((file) => file.replace(".yml", ""));

function readTemplates(folder: string): Template[] {
  return list(TEMPLATES, folder, ".github", "workflows").map((file) => {
    const text = read(TEMPLATES, folder, ".github", "workflows", file);
    return { file, text, workflow: parse(text) };
  });
}

/** Lo que cumple toda plantilla: triggers del §11, sin ejecuciones dobles y el contrato del workflow central. */
function checkTemplate({ workflow }: Template, name: string) {
  it("tiene los triggers del §11", () => {
    const { required, optional } = TRIGGERS[name]!;
    const events = Object.keys(workflow.on);
    expect(events).toEqual(expect.arrayContaining(required));
    expect([...required, ...optional]).toEqual(expect.arrayContaining(events));
  });

  it("un commit de un PR no se ejecuta dos veces: push limita sus ramas", () => {
    if (!("push" in workflow.on && "pull_request" in workflow.on)) return;
    const branches = workflow.on.push?.branches ?? [];
    expect(branches.length).toBeGreaterThan(0);
    for (const branch of branches) expect(branch).not.toContain("*");
  });

  it.each(Object.entries(workflow.jobs))("el job %s respeta el contrato del workflow central", (_name, job) => {
    expect(job.uses.startsWith(`${ORG}/devops-framework/`)).toBe(true);
    const { inputs } = parse(read(".github", "workflows", `${central(job)}.yml`)).on.workflow_call;
    for (const input of Object.keys(job.with ?? {})) expect(inputs).toHaveProperty(input);

    const contract = read("docs", "contracts", `${central(job)}.md`);
    const block = /## Permisos[\s\S]*?```yaml\n([\s\S]*?)```/.exec(contract)![1]!;
    const required = parse(block).permissions as Record<string, string>;
    for (const [scope, level] of Object.entries(required)) expect(workflow.permissions[scope]).toBe(level);
  });
}

describe("plantillas opcionales", () => {
  const templates = readTemplates(EXTRAS);

  it("ningún perfil activa su capacidad", () => {
    for (const profile of profiles) {
      const { config } = expectOk(run(read(TEMPLATES, profile, ".devops", "config.yml")));
      for (const template of templates) expect((config.workflows as Record<string, boolean>)[calls(template)[0]!]).toBe(false);
    }
  });

  describe.each(templates)("$file", (template) => {
    it("llama a un workflow central con su nombre", () => {
      expect(calls(template)).toEqual([template.file.replace(".yml", "")]);
    });
    checkTemplate(template, calls(template)[0]!);
  });
});

it("hay una carpeta por perfil", () => {
  const folders = list(TEMPLATES).filter((name) => name !== "README.md" && name !== EXTRAS);
  expect(folders.sort()).toEqual([...profiles].sort());
});

describe.each(profiles)("perfil %s", (profile) => {
  const configText = read(TEMPLATES, profile, ".devops", "config.yml");
  const { config } = expectOk(run(configText));
  const templates = readTemplates(profile);

  it("su config.yml es válido y elige el perfil", () => {
    expect(config).toMatchObject({ framework: { profile } });
  });

  it("cubre las capacidades del perfil que ya tienen workflow central, una vez cada una", () => {
    const active = Object.entries(config.workflows as Record<string, boolean>).filter(([, on]) => on);
    const available = active.map(([name]) => name).filter((name) => exists(".github", "workflows", `${name}.yml`));
    const called = templates.flatMap(calls);
    expect(called.sort()).toEqual(available.filter((name) => !INCLUDED_IN[name]).sort());
    for (const name of available) if (INCLUDED_IN[name]) expect(called).toContain(INCLUDED_IN[name]);
  });

  it("no hay ejecuciones circulares: un workflow_run solo sigue a otro de la plantilla, sin ciclos", () => {
    const follows = new Map(templates.map(({ workflow }) => [workflow.name, workflow.on.workflow_run?.workflows ?? []]));
    expect(follows.size, "nombres repetidos").toBe(templates.length);
    const visit = (name: string, trail: string[]): void => {
      expect(trail, `ciclo: ${[...trail, name].join(" → ")}`).not.toContain(name);
      expect(follows.has(name), `"${name}" no está en la plantilla`).toBe(true);
      for (const previous of follows.get(name)!) visit(previous, [...trail, name]);
    };
    for (const name of follows.keys()) visit(name, []);
  });

  // Los perfiles sin workflows disponibles todavía no tienen nada más que comprobar.
  if (templates.length === 0) return;

  describe.each(templates)("$file", (template) => {
    const { text, workflow } = template;

    // La Propuesta solo tiene ejemplo literal de algunos workflows (§6).
    const literal = LITERALS[calls(template)[0]!];
    it.runIf(literal)("es el ejemplo literal de la Propuesta con ORG sustituido", () => {
      const original = body(read("tests", "fixtures", "proposal", literal!));
      expect(original).toContain("ORG/devops-framework/");
      expect(text).toBe(original.replaceAll("ORG/", `${ORG}/`));
    });

    checkTemplate(template, calls(template)[0]!);
  });
});
