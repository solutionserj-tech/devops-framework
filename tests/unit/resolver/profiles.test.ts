/** Perfiles (§04, SDF-32/34): contenido, precedencia perfil × config × input × política y avisos. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { expectFail, expectOk, MINIMAL, repoRoot, run, tempFramework } from "./helpers";

/** Tabla del §04 de la Propuesta. */
const PROFILES = {
  basic: ["ci", "security"],
  standard: ["cd", "ci", "code-quality", "security"],
  advanced: ["cd", "ci", "code-quality", "dora-metrics", "observability", "security"],
  infrastructure: ["compliance", "iac-scan", "infrastructure", "security"],
  library: ["artifact", "ci", "release", "security"],
};

const withProfile = (name: string, rest = "") => `${MINIMAL}framework: { profile: ${name} }\n${rest}`;
const ofType = (type: string, rest = "") => `version: "1.0"\nproject: { name: demo, type: ${type} }\n${rest}`;

function activeCapabilities(configText: string): string[] {
  const { workflows } = expectOk(run(configText)).config as { workflows: Record<string, boolean> };
  return Object.keys(workflows).filter((name) => workflows[name]).sort();
}

const schema = JSON.parse(readFileSync(path.join(repoRoot, "configs/schemas/config.v1.schema.json"), "utf8"));

describe("contenido de los perfiles", () => {
  it.each(Object.entries(PROFILES))("%s activa las capacidades del §04", (name, capabilities) => {
    expect(activeCapabilities(withProfile(name))).toEqual(capabilities);
  });

  it("hay un archivo por cada perfil que admite el schema", () => {
    const files = readdirSync(path.join(repoRoot, "configs/defaults/profiles")).map((f) => f.replace(".yml", ""));
    expect(files.sort()).toEqual([...schema.properties.framework.properties.profile.enum].sort());
  });

  it("toda capacidad queda en true o false: ninguna sin definir", () => {
    const { workflows } = expectOk(run(withProfile("infrastructure"))).config as { workflows: object };
    expect(Object.keys(workflows).sort()).toEqual(Object.keys(schema.properties.workflows.properties).sort());
  });
});

describe("elección del perfil", () => {
  it.each([
    ["backend", "basic"],
    ["frontend", "basic"],
    ["library", "library"],
    ["infrastructure", "infrastructure"],
  ])("un proyecto %s sin perfil usa %s", (type, profile) => {
    expect(expectOk(run(ofType(type))).config).toMatchObject({ framework: { profile } });
    expect(activeCapabilities(ofType(type))).toEqual(PROFILES[profile as keyof typeof PROFILES]);
  });

  it("el perfil de config.yml gana al del tipo de proyecto", () => {
    expect(activeCapabilities(ofType("library", "framework: { profile: basic }\n"))).toEqual(PROFILES.basic);
  });
});

describe("precedencia", () => {
  it("workflows: ajusta lo que aporta el perfil, en ambos sentidos", () => {
    const { config, sources } = expectOk(run(withProfile("standard", "workflows: { cd: false, variables-scan: true }\n")));
    expect(config).toMatchObject({ workflows: { ci: true, cd: false, "variables-scan": true } });
    expect(sources["workflows.ci"]).toEqual({ layer: "profile", file: "configs/defaults/profiles/standard.yml" });
    expect(sources["workflows.cd"]!.layer).toBe("config");
    expect(sources["workflows.release"]!.layer).toBe("organization");
  });

  it.each(Object.keys(schema.properties.workflows.properties).filter((name) => name !== "security"))(
    "%s se activa y desactiva por separado (SDF-36)",
    (capability) => {
      const others = (active: string[]) => active.filter((name) => name !== capability);
      const on = activeCapabilities(withProfile("advanced", `workflows: { ${capability}: true }\n`));
      const off = activeCapabilities(withProfile("advanced", `workflows: { ${capability}: false }\n`));
      expect(on).toContain(capability);
      expect(off).not.toContain(capability);
      expect(others(on)).toEqual(others(off));
    },
  );

  it("el perfil gana al tipo de proyecto", () => {
    const root = tempFramework({
      "configs/defaults/profiles/basic.yml": "workflows: { security: true }\nci: { tests: { integration: { enabled: false } } }\n",
    });
    const { config, sources } = expectOk(run(MINIMAL, {}, root));
    expect(config).toMatchObject({ ci: { tests: { integration: { enabled: false } } } });
    expect(sources["ci.tests.integration.enabled"]!.layer).toBe("profile");
  });

  describe.each(Object.keys(PROFILES))("con el perfil %s", (profile) => {
    it("los inputs ganan a config.yml", () => {
      const { config } = expectOk(run(withProfile(profile, "runtime: { language: java }\n"), { runtime: "node" }));
      expect(config).toMatchObject({ runtime: { language: "node" }, framework: { profile } });
    });

    it.each([
      ["workflows: { security: false }", "workflows.security"],
      ["security: { sca: false }", "security.sca"],
      ["security: { secrets: false }", "security.secrets"],
    ])("una política no se puede debilitar con %s", (override, key) => {
      const { errors } = expectFail(run(withProfile(profile, `${override}\n`)));
      expect(errors).toEqual([expect.objectContaining({ keyword: "policy", path: key, line: 6 })]);
    });
  });
});

describe("capacidades que el framework aún no incluye", () => {
  it("avisa una sola vez, sin fallar, e indica de dónde salen", () => {
    const { warnings } = expectOk(run(withProfile("standard")));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ severity: "warning", keyword: "capability", path: "workflows.cd" });
    expect(warnings[0]!.message).toMatch(/cd, security, code-quality\.$/);
    expect(warnings[0]!.hint).toContain("configs/defaults/profiles/standard.yml");
  });

  it("señala la línea de config.yml si la activa el repositorio", () => {
    const { warnings } = expectOk(run(withProfile("basic", "workflows:\n  cd: true\n")));
    expect(warnings[0]).toMatchObject({ file: ".devops/config.yml", line: 7 });
  });

  it("no avisa si existen los workflows de todas las capacidades activas", () => {
    const root = tempFramework({ ".github/workflows/security.yml": "" });
    expect(expectOk(run(MINIMAL, {}, root)).warnings).toEqual([]);
  });
});
