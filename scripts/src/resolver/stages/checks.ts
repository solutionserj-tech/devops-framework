/** Etapas 4 a 6: comprobar la configuración ya combinada. */
import { issueAt, type Issue } from "../locate";
import { getAt } from "../paths";
import { describeRequirement, enforcePolicies, type Policy, type PolicyViolation } from "../policies";
import type { SchemaValidator } from "../schema";
import { findSchemaIssues } from "../schema-messages";
import type { LayeredConfig } from "../merge";
import type { JsonObject } from "../types";

/** Gestores de paquetes válidos para cada runtime (§08.1), tenga o no adapter todavía. */
const COMPATIBLE_PACKAGE_MANAGERS: Readonly<Record<string, readonly string[]>> = {
  node: ["npm", "pnpm", "yarn", "bun"],
  java: ["maven", "gradle"],
  python: ["pip", "poetry", "uv"],
  dotnet: ["nuget"],
  go: ["go-modules"],
  php: ["composer"],
  ruby: ["bundler"],
};

/**
 * Fija los valores obligatorios que falten y devuelve los problemas restantes.
 * Las políticas van primero: sus valores también deben cumplir el schema.
 */
export function enforceAndCheck(config: LayeredConfig, schema: SchemaValidator, policies: readonly Policy[]): Issue[] {
  const policyIssues = enforcePolicies(config, policies).map(policyIssue);
  return [...policyIssues, ...findSchemaIssues(config.value, schema), ...findCompatibilityIssues(config.value)];
}

/** Las políticas obligatorias no pueden debilitarse (ADR 0005). */
export function policyIssue({ policy, rule, received }: PolicyViolation): Issue {
  return issueAt(rule.path, {
    severity: "error",
    keyword: "policy",
    message: `\`${rule.path}: ${JSON.stringify(received)}\` no está permitido por una política obligatoria.`,
    hint: `Valor permitido: ${describeRequirement(rule)}. Política: ${policy.file} (${policy.id}) — ${rule.reason}`,
  });
}

/** Regla semántica que el schema no expresa. */
function findCompatibilityIssues(config: JsonObject): Issue[] {
  const language = getAt(config, ["runtime", "language"]);
  const manager = getAt(config, ["packageManager", "name"]);
  if (typeof language !== "string" || typeof manager !== "string") return [];

  const allowed = COMPATIBLE_PACKAGE_MANAGERS[language] ?? [];
  if (allowed.includes(manager)) return [];
  return [
    issueAt("packageManager.name", {
      severity: "error",
      keyword: "compatibility",
      message: `El gestor de paquetes "${manager}" no es compatible con el runtime "${language}".`,
      hint: `Gestores válidos para ${language}: ${allowed.join(", ")}.`,
    }),
  ];
}
