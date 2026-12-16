/** Branching Strategy Engine (§8.2, SDF-35/39): evento + rama → intención. */
import { describe, expect, it } from "vitest";
import { readRun, resolveIntent, type Branching } from "../../../scripts/src/branching/intent";

type Env = NodeJS.ProcessEnv;

const push = (branch: string): Env => ({ GITHUB_EVENT_NAME: "push", GITHUB_REF_TYPE: "branch", GITHUB_REF_NAME: branch });
const manual = (branch: string): Env => ({ ...push(branch), GITHUB_EVENT_NAME: "workflow_dispatch" });
const schedule: Env = { ...push("main"), GITHUB_EVENT_NAME: "schedule" };
const tag: Env = { GITHUB_EVENT_NAME: "push", GITHUB_REF_TYPE: "tag", GITHUB_REF_NAME: "v1.2.3" };
const release: Env = { ...tag, GITHUB_EVENT_NAME: "release" };
const pullRequest = (base: string, head = "feature/x"): Env => ({
  GITHUB_EVENT_NAME: "pull_request",
  GITHUB_REF_TYPE: "branch",
  GITHUB_REF_NAME: "12/merge",
  GITHUB_BASE_REF: base,
  GITHUB_HEAD_REF: head,
});

const intent = (branching: Branching, env: Env) => resolveIntent(branching, readRun(env)!);

describe.each([
  {
    strategy: "git-flow",
    cases: [
      [push("main"), "production-release"],
      [push("develop"), "integrate"],
      [push("release/1.2"), "release-candidate"],
      [push("hotfix/login"), "hotfix"],
      [push("feature/x"), "validate"],
      [pullRequest("main"), "validate"],
      [manual("develop"), "integrate"],
      [tag, "production-release"],
    ],
  },
  {
    strategy: "github-flow",
    cases: [
      [push("main"), "production-release"],
      [push("develop"), "validate"],
      [push("main-old"), "validate"],
      [pullRequest("main"), "validate"],
      [manual("main"), "production-release"],
      [release, "production-release"],
    ],
  },
  {
    strategy: "trunk-based",
    cases: [
      [push("main"), "integrate"],
      [push("trunk"), "integrate"],
      [push("fix/y"), "validate"],
      [pullRequest("trunk"), "validate"],
      [tag, "release"],
      [release, "release"],
    ],
  },
] satisfies Array<{ strategy: string; cases: Array<[Env, string]> }>)("$strategy", ({ strategy, cases }) => {
  it.each(cases.map(([env, expected]) => [env.GITHUB_EVENT_NAME, env.GITHUB_BASE_REF ?? env.GITHUB_REF_NAME, expected, env] as const))(
    "%s en %s → %s",
    (_event, _branch, expected, env) => expect(intent({ strategy }, env)).toBe(expected),
  );

  it("lo que no es un push, una ejecución manual ni una release solo valida", () => {
    for (const env of [schedule, { ...push("main"), GITHUB_EVENT_NAME: "workflow_run" }]) {
      expect(intent({ strategy }, env)).toBe("validate");
    }
  });

  it("el nombre de la rama de origen de un PR no cambia la intención", () => {
    for (const head of ["main", "release/9", "hotfix/9"]) expect(intent({ strategy }, pullRequest("main", head))).toBe("validate");
  });
});

describe("custom", () => {
  const branching: Branching = {
    strategy: "custom",
    rules: [
      { branch: "main", events: ["push"], intent: "production-release" },
      { branch: "release/*", intent: "release-candidate" },
      { branch: "v1.x", intent: "maintenance" },
      { branch: "*", events: ["pull_request"], intent: "validate" },
    ],
  };

  it.each([
    ["gana la primera regla que coincide", push("main"), "production-release"],
    ["sin events aplica a todos", manual("release/a/b"), "release-candidate"],
    ["en un PR cuenta la rama destino", pullRequest("main", "release/1"), "validate"],
    ["solo * es comodín", push("v1.x"), "maintenance"],
    ["el punto es literal", push("v1ax"), undefined],
    ["ninguna regla coincide", push("feature/x"), undefined],
    ["un tag no coincide con una regla de push", { ...tag, GITHUB_REF_NAME: "main" }, undefined],
  ])("%s", (_case, env, expected) => expect(intent(branching, env)).toBe(expected));
});

it("fuera de GitHub Actions no hay ejecución que interpretar", () => expect(readRun({})).toBeUndefined());
