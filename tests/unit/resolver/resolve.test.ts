import { describe, expect, it } from "vitest";
import { expectFail, expectOk, MINIMAL, run, tempFramework } from "./helpers";

describe("errores accionables (§13 criterio 4)", () => {
  it("indica la línea de la clave desconocida y sugiere la correcta", () => {
    const { errors } = expectFail(
      run(`version: "1.0"
project: { name: node-api, type: backend }
ci:
  test:
    unit: { enabled: true }
`),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ path: "ci.test", line: 4, col: 3, keyword: "additionalProperties" });
    expect(errors[0]!.hint).toContain("¿Quisiste decir `tests`?");
  });

  it("sugiere comillas cuando una versión llega como número", () => {
    const { errors } = expectFail(run(`${MINIMAL}runtime:\n  language: node\n  version: 22\n`));
    expect(errors[0]).toMatchObject({ path: "runtime.version", line: 7 });
    expect(errors[0]!.hint).toBe('Escríbelo entre comillas: "22".');
  });

  it("lista los valores permitidos y sugiere el más parecido", () => {
    const { errors } = expectFail(run(`${MINIMAL}runtime:\n  language: nodejs\n`));
    expect(errors[0]!.message).toContain('"nodejs"');
    expect(errors[0]!.hint).toMatch(/^¿Quisiste decir "node"\? Valores permitidos: node, java/);
  });

  it("reporta errores de sintaxis YAML con su línea", () => {
    const { errors } = expectFail(run(`version: "1.0"\nproject:\n  name: [sin cerrar\n`));
    expect(errors[0]).toMatchObject({ keyword: "yaml", file: ".devops/config.yml" });
    expect(errors[0]!.line).toBeGreaterThan(0);
  });

  it("rechaza claves duplicadas", () => {
    const { errors } = expectFail(run(`${MINIMAL}project:\n  name: otro\n`));
    expect(errors[0]!.keyword).toBe("yaml");
  });

  it("rechaza un archivo vacío", () => {
    const { errors } = expectFail(run("# solo comentarios\n"));
    expect(errors[0]!.message).toContain("está vacío");
  });

  it("detecta un gestor de paquetes incompatible con el runtime", () => {
    const { errors } = expectFail(run(`${MINIMAL}runtime: { language: java }\npackageManager: { name: pnpm }\n`));
    expect(errors[0]).toMatchObject({ keyword: "compatibility", path: "packageManager.name", line: 6 });
    expect(errors[0]!.hint).toBe("Gestores válidos para java: maven, gradle.");
  });
});

describe("precedencia (§05): organization < project-type < config.yml < inputs", () => {
  it("aplica los defaults de la organización a lo que el repositorio no informa", () => {
    const { config, sources } = expectOk(run(MINIMAL));
    expect(config).toMatchObject({ ci: { lint: { enabled: true } }, branching: { strategy: "github-flow" } });
    expect(sources["ci.lint.enabled"]).toEqual({ layer: "organization", file: "configs/defaults/organization.yml" });
  });

  it("los defaults del tipo de proyecto ganan a los de la organización", () => {
    const { config, sources } = expectOk(run(MINIMAL));
    expect(config).toMatchObject({ ci: { tests: { integration: { enabled: true } } } });
    expect(sources["ci.tests.integration.enabled"]!.layer).toBe("project-type");
  });

  it("config.yml gana a los defaults, combinando objetos clave a clave", () => {
    const { config } = expectOk(run(`${MINIMAL}ci:\n  tests:\n    coverage: { threshold: 90 }\n`));
    expect(config).toMatchObject({ ci: { tests: { coverage: { enabled: true, threshold: 90 } } } });
  });

  it("un `false` explícito en config.yml se respeta (no se confunde con 'no informado')", () => {
    const { config, sources } = expectOk(run(`${MINIMAL}ci:\n  lint: { enabled: false }\n`));
    expect(config).toMatchObject({ ci: { lint: { enabled: false } } });
    expect(sources["ci.lint.enabled"]!.layer).toBe("config");
  });

  it("un input explícito gana a config.yml", () => {
    const { config, sources } = expectOk(
      run(`${MINIMAL}runtime: { language: java }\npackageManager: { name: maven }\n`, { runtime: "node", "package-manager": "pnpm" }),
    );
    expect(config).toMatchObject({ runtime: { language: "node" }, packageManager: { name: "pnpm" } });
    expect(sources["runtime.language"]).toEqual({ layer: "input", input: "runtime" });
  });

  it("un input vacío significa 'no informado' y no sobrescribe", () => {
    const { config } = expectOk(run(`${MINIMAL}runtime: { language: java }\n`, { runtime: "" }));
    expect(config).toMatchObject({ runtime: { language: "java" } });
  });

  it("un input inválido falla indicando que viene del workflow", () => {
    const { errors } = expectFail(run(MINIMAL, { runtime: "cobol" }));
    expect(errors[0]).toMatchObject({ path: "runtime.language", keyword: "enum" });
    expect(errors[0]!.file).toBeUndefined();
    expect(errors[0]!.hint).toContain("input `runtime`");
  });

  it("rechaza inputs que no participan en la precedencia", () => {
    const { errors } = expectFail(run(MINIMAL, { "no-existe": "x" }));
    expect(errors[0]!.message).toBe("Input desconocido `no-existe`.");
  });
});

describe("políticas obligatorias (ADR 0005)", () => {
  it("falla si config.yml desactiva un control obligatorio, con línea, valor permitido y política", () => {
    const { errors } = expectFail(run(`${MINIMAL}security:\n  sca: true\n  secrets: false\n`));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ keyword: "policy", path: "security.secrets", file: ".devops/config.yml", line: 7 });
    expect(errors[0]!.hint).toContain("Valor permitido: true");
    expect(errors[0]!.hint).toContain("configs/policies/security.yml (security-baseline)");
  });

  it("reporta la infracción de política junto con los errores de schema, en una sola pasada", () => {
    const { errors } = expectFail(run(`${MINIMAL}security:\n  secrets: false\nci:\n  test: {}\n`));
    expect(errors.map((e) => [e.keyword, e.path, e.line])).toEqual([
      ["additionalProperties", "ci.test", 8],
      ["policy", "security.secrets", 6],
    ]);
  });

  it.each([
    ["sca-enabled", "security.sca"],
    ["secrets-enabled", "security.secrets"],
  ])("falla si el input %s desactiva un control obligatorio", (input, key) => {
    const { errors } = expectFail(run(MINIMAL, { [input]: "false" }));
    expect(errors).toEqual([expect.objectContaining({ keyword: "policy", path: key })]);
  });

  it("los inputs de §6.2 activan y desactivan los controles opcionales", () => {
    const inputs = { "sast-enabled": "false", "container-scan-enabled": "true", "iac-scan-enabled": "true" };
    expect(expectOk(run(MINIMAL, inputs)).config).toMatchObject({ security: { sast: false, container: true, iac: true } });
  });

  it("la política prevalece aunque un input gane a config.yml", () => {
    const root = tempFramework({
      "configs/policies/runtime.yml": `id: runtime-node
rules:
  - path: runtime.language
    equals: node
    reason: prueba
`,
    });
    const { errors } = expectFail(run(MINIMAL, { runtime: "java" }, root));
    expect(errors[0]).toMatchObject({ keyword: "policy", path: "runtime.language" });
    expect(errors[0]!.hint).toContain("input `runtime`");
  });

  it("si nadie informa el valor, la política lo fija", () => {
    const root = tempFramework({
      "configs/defaults/organization.yml": "framework: { version: v1 }\n",
    });
    const { config, sources } = expectOk(run(MINIMAL, {}, root));
    expect(config).toMatchObject({ security: { sca: true, secrets: true } });
    expect(sources["security.sca"]).toEqual({ layer: "policy", file: "configs/policies/security.yml" });
  });

  it("admite reglas de mínimo numérico", () => {
    const root = tempFramework({
      "configs/policies/coverage.yml": `id: coverage-floor
rules:
  - path: ci.tests.coverage.threshold
    minimum: 70
    reason: cobertura mínima
`,
    });
    expectOk(run(`${MINIMAL}ci: { tests: { coverage: { threshold: 75 } } }\n`, {}, root));
    const { errors } = expectFail(run(`${MINIMAL}ci: { tests: { coverage: { threshold: 60 } } }\n`, {}, root));
    expect(errors[0]!.hint).toContain("Valor permitido: ≥ 70");
  });
});

describe("salida", () => {
  it("emite una matrix de un solo paquete", () => {
    expect(expectOk(run(MINIMAL)).matrix).toEqual([{ name: "node-api", path: "." }]);
  });
});
