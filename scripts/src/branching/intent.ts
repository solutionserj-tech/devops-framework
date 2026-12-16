/** Branching Strategy Engine (§8.2, SDF-35): traduce evento y rama a una intención normalizada. */
import { STRATEGIES, type BranchRule } from "./strategies";

/** La ejecución de GitHub Actions, en los términos que usan las reglas. */
export interface Run {
  event: string;
  branch: string;
}

/** `branching` de la configuración resuelta, ya validada por el schema. */
export interface Branching {
  strategy: string;
  /** Solo con `strategy: custom`. */
  rules?: readonly BranchRule[];
}

/** Intención de la ejecución, o `undefined` si ninguna regla de `custom` coincide. */
export function resolveIntent({ strategy, rules = [] }: Branching, run: Run): string | undefined {
  const candidates = STRATEGIES[strategy] ?? rules;
  return candidates.find((rule) => matches(rule, run))?.intent;
}

/** Datos de la ejecución según las variables del runner, o `undefined` fuera de GitHub Actions. */
export function readRun(env: NodeJS.ProcessEnv): Run | undefined {
  const { GITHUB_EVENT_NAME: event, GITHUB_REF_NAME: ref = "", GITHUB_REF_TYPE: refType, GITHUB_BASE_REF: base } = env;
  if (!event) return undefined;
  // En un PR cuenta la rama destino: la de origen la elige quien lo abre, también desde un fork.
  if (event === "pull_request" || event === "pull_request_target") return { event: "pull_request", branch: base ?? "" };
  // Un tag equivale a una release, para que no coincida con las reglas de ramas.
  if (refType === "tag") return { event: "release", branch: ref };
  return { event, branch: ref };
}

function matches({ branch, events }: BranchRule, run: Run): boolean {
  return (!events || events.includes(run.event)) && toRegExp(branch).test(run.branch);
}

function toRegExp(pattern: string): RegExp {
  const literals = pattern.split("*").map((text) => text.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${literals.join(".*")}$`);
}
