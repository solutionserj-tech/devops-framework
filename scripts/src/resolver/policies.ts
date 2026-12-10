import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { LayeredConfig } from "./merge";
import { deepEqual, formatValue, getAt, isPlainObject, splitPath } from "./paths";
import { parseYamlSource } from "./yaml-source";
import type { Json } from "./types";

/**
 * Regla obligatoria (configs/policies/*.yml). Exactamente una de `equals` o `minimum`.
 * Si ninguna capa aporta el valor, la política lo fija; si alguna lo debilita, el resolver falla (ADR 0005).
 */
export interface PolicyRule {
  path: string;
  equals?: Json;
  minimum?: number;
  reason: string;
}

export interface Policy {
  id: string;
  /** Ruta relativa a la raíz del framework. */
  file: string;
  description?: string;
  rules: PolicyRule[];
}

export interface PolicyViolation {
  policy: Policy;
  rule: PolicyRule;
  received: Json | undefined;
}

export class PolicyFileError extends Error {}

export function loadPolicies(frameworkRoot: string): Policy[] {
  const dir = path.join(frameworkRoot, "configs", "policies");
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort();
  } catch {
    return [];
  }
  return files.map((f) => {
    const rel = `configs/policies/${f}`;
    const src = parseYamlSource(readFileSync(path.join(dir, f), "utf8"), rel);
    const data = src.data;
    const fail = (why: string) => new PolicyFileError(`Política inválida en ${rel}: ${why}`);
    if (src.errors.length) throw fail(src.errors[0]!.message);
    if (!isPlainObject(data) || typeof data.id !== "string" || !Array.isArray(data.rules)) {
      throw fail("se esperaban las claves `id` (texto) y `rules` (lista).");
    }
    const rules = data.rules.map((r, i): PolicyRule => {
      if (!isPlainObject(r) || typeof r.path !== "string" || typeof r.reason !== "string") {
        throw fail(`la regla ${i} necesita \`path\` y \`reason\`.`);
      }
      const hasEquals = "equals" in r;
      const hasMinimum = typeof r.minimum === "number";
      if (hasEquals === hasMinimum) throw fail(`la regla ${i} (${r.path}) necesita exactamente uno de \`equals\` o \`minimum\`.`);
      return hasEquals
        ? { path: r.path, equals: r.equals as Json, reason: r.reason }
        : { path: r.path, minimum: r.minimum as number, reason: r.reason };
    });
    return {
      id: data.id,
      file: rel,
      description: typeof data.description === "string" ? data.description : undefined,
      rules,
    };
  });
}

export function describeRequirement(rule: PolicyRule): string {
  return rule.minimum !== undefined ? `≥ ${rule.minimum}` : formatValue(rule.equals);
}

export function satisfies(rule: PolicyRule, value: Json): boolean {
  return rule.minimum !== undefined ? typeof value === "number" && value >= rule.minimum : deepEqual(value, rule.equals);
}

/** Infracciones en un objeto suelto (sin fijar valores). Útil aunque el objeto no cumpla el schema. */
export function findViolations(value: Json, policies: readonly Policy[]): PolicyViolation[] {
  const violations: PolicyViolation[] = [];
  for (const policy of policies) {
    for (const rule of policy.rules) {
      const current = getAt(value, splitPath(rule.path));
      if (current !== undefined && !satisfies(rule, current)) violations.push({ policy, rule, received: current });
    }
  }
  return violations;
}

/** Aplica las políticas sobre la configuración combinada: fija los valores ausentes y devuelve las infracciones. */
export function enforcePolicies(config: LayeredConfig, policies: readonly Policy[]): PolicyViolation[] {
  for (const policy of policies) {
    for (const rule of policy.rules) {
      if (getAt(config.value, splitPath(rule.path)) === undefined) {
        config.set(rule.path, (rule.equals ?? rule.minimum) as Json, { layer: "policy", file: policy.file });
      }
    }
  }
  return findViolations(config.value, policies);
}
