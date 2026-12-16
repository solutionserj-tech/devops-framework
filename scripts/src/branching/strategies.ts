/** Estrategias de ramas del §8.2, con el mismo formato de reglas que `strategy: custom`. */

export interface BranchRule {
  /** Patrón de rama; `*` equivale a cualquier texto, incluido `/`. */
  branch: string;
  /** Eventos a los que aplica. Ausente: todos. */
  events?: readonly string[];
  intent: string;
}

/** Una ejecución manual se interpreta como un push a la misma rama. */
const PUSH = ["push", "workflow_dispatch"];
/** Publicar una release o subir un tag. */
const RELEASE = ["release"];

/** El resto (pull requests, ramas de trabajo, schedule…) solo valida: nunca publica. */
const OTHERWISE_VALIDATE: BranchRule = { branch: "*", intent: "validate" };

/** Reglas evaluadas en orden; gana la primera que coincide. */
export const STRATEGIES: Readonly<Record<string, readonly BranchRule[]>> = {
  "git-flow": [
    { branch: "main", events: PUSH, intent: "production-release" },
    { branch: "develop", events: PUSH, intent: "integrate" },
    { branch: "release/*", events: PUSH, intent: "release-candidate" },
    { branch: "hotfix/*", events: PUSH, intent: "hotfix" },
    { branch: "*", events: RELEASE, intent: "production-release" },
    OTHERWISE_VALIDATE,
  ],
  "github-flow": [
    { branch: "main", events: PUSH, intent: "production-release" },
    { branch: "*", events: RELEASE, intent: "production-release" },
    OTHERWISE_VALIDATE,
  ],
  "trunk-based": [
    { branch: "main", events: PUSH, intent: "integrate" },
    { branch: "trunk", events: PUSH, intent: "integrate" },
    { branch: "*", events: RELEASE, intent: "release" },
    OTHERWISE_VALIDATE,
  ],
};
