/**
 * Comprobaciones de variables-scan.yml y environment-validation.yml (§3.4, §6.4, ADR 0016).
 * Trabaja solo con nombres: nunca recibe el valor de un secreto ni imprime el de una variable.
 */
import { key, type Kind, type Reference } from "./references";

export interface Needs {
  vars?: string[];
  secrets?: string[];
}
export interface Declared extends Needs {
  environments?: Record<string, Needs>;
}

export interface CheckInput {
  declared: Declared;
  references: Reference[];
  /** Presencia de cada variable, normalizada. Una que no esté en el mapa no se comprobó. */
  vars: ReadonlyMap<string, boolean>;
  /** Presencia de cada secreto, normalizado. Sin mapa, no se comprobaron. */
  secrets?: ReadonlyMap<string, boolean>;
  /** Entorno validado. Sin él, el ámbito es el repositorio y la organización. */
  environment?: string;
  configFile: string;
}

export interface Finding {
  severity: "error" | "warning";
  message: string;
  hint?: string;
  file?: string;
  line?: number;
}

export type Status = "present" | "missing" | "unchecked";

export interface Row {
  kind: Kind;
  name: string;
  declared: boolean;
  references: Reference[];
  status: Status;
}

export interface Report {
  rows: Row[];
  findings: Finding[];
}

/** Convención de la organización. GitHub reserva GITHUB_ y no admite otros caracteres. */
export const NAME = /^(?!GITHUB_)[A-Z][A-Z0-9_]*$/;
/** Huecos por tipo para comprobar la presencia en el workflow sin leer valores (ADR 0016). */
export const MAX_NAMES = 30;

const LABEL: Record<Kind, string> = { vars: "La variable", secrets: "El secreto" };

/** Lo que pide el ámbito: lo declarado y lo referenciado en sus jobs. */
function inScope({ declared, references, environment }: CheckInput) {
  const needs: Needs = environment === undefined ? declared : (declared.environments?.[environment] ?? {});
  const refs = references.filter(({ scope }) =>
    environment === undefined ? scope.type === "repository" : scope.type === "environment" && scope.name === environment,
  );
  return { needs, refs };
}

/** Nombres de un tipo que el workflow debe comprobar, en orden y sin repetir. */
export function namesToCheck(input: Omit<CheckInput, "vars" | "secrets">, kind: Kind): string[] {
  const { needs, refs } = inScope({ ...input, vars: new Map() });
  const names = [...(needs[kind] ?? []), ...refs.filter((r) => r.kind === kind).map((r) => r.name)].filter((name) => NAME.test(name));
  return [...new Set(names)].sort();
}

/** Error si se valida un entorno que config.yml no declara. */
export function undeclaredEnvironment({ declared, environment, configFile }: Pick<CheckInput, "declared" | "environment" | "configFile">): Finding | undefined {
  if (environment === undefined || declared.environments?.[environment]) return undefined;
  const known = Object.keys(declared.environments ?? {});
  return {
    severity: "error",
    file: configFile,
    message: `El entorno "${environment}" no está en variables.environments.`,
    hint: known.length > 0 ? `Entornos declarados: ${known.join(", ")}.` : "Declara lo que necesita en variables.environments.<entorno>.",
  };
}

export function check(input: CheckInput): Report {
  const { environment, configFile } = input;
  const { needs, refs } = inScope(input);
  const findings: Finding[] = [];

  const environmentError = undeclaredEnvironment(input);
  if (environmentError) return { rows: [], findings: [environmentError] };

  // Convención: en el repositorio se revisan todas las referencias; en un entorno, las suyas.
  for (const ref of environment === undefined ? input.references : refs) {
    if (NAME.test(ref.name)) continue;
    findings.push({
      severity: "error",
      file: ref.file,
      line: ref.line,
      message: `${ref.kind}.${ref.name} no sigue la convención de nombres.`,
      hint: "Usa MAYÚSCULAS, dígitos y guiones bajos, sin el prefijo GITHUB_, p. ej. API_URL.",
    });
  }

  const rows = new Map<string, Row>();
  const row = (kind: Kind, name: string) => {
    const id = `${kind}:${key(name)}`;
    if (!rows.has(id)) rows.set(id, { kind, name: key(name), declared: false, references: [], status: "unchecked" });
    return rows.get(id)!;
  };
  for (const kind of ["vars", "secrets"] as const) for (const name of needs[kind] ?? []) row(kind, name).declared = true;
  for (const ref of refs) if (NAME.test(ref.name)) row(ref.kind, ref.name).references.push(ref);

  const where = environment === undefined ? "en el repositorio ni en la organización" : `en el entorno ${environment}, el repositorio ni la organización`;
  for (const item of rows.values()) {
    item.status = statusOf(item, input);
    if (item.status === "missing") findings.push(missing(item, where, configFile, environment));
    else if (item.status === "unchecked" && item.kind === "secrets" && !item.declared) {
      const [first] = item.references;
      findings.push({
        severity: "warning",
        file: first!.file,
        line: first!.line,
        message: `secrets.${item.name} no está declarado en ${declaredPath(environment)}: no se puede comprobar que exista.`,
        hint: "Declara los secretos que usa el repositorio. Su presencia solo se comprueba con check-secrets (ADR 0016).",
      });
    }
  }

  if (environment === undefined) findings.push(...environmentWarnings(input));
  const sorted = [...rows.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  return { rows: sorted, findings };
}

function statusOf({ kind, name }: Row, { vars, secrets }: CheckInput): Status {
  const present = (kind === "vars" ? vars : secrets)?.get(name);
  return present === undefined ? "unchecked" : present ? "present" : "missing";
}

function missing(item: Row, where: string, configFile: string, environment?: string): Finding {
  const [first, ...others] = item.references;
  const more = others.length > 0 ? ` (y ${others.length} ${others.length === 1 ? "referencia más" : "referencias más"})` : "";
  const settings = environment === undefined ? "Settings → Secrets and variables → Actions" : `Settings → Environments → ${environment}`;
  return {
    severity: "error",
    file: first?.file ?? configFile,
    line: first?.line,
    message: `${LABEL[item.kind]} ${item.name} no existe ${where}${first ? `: ${item.kind}.${item.name} se evalúa como texto vacío${more}` : ""}.`,
    hint: `Créal${item.kind === "vars" ? "a" : "o"} en ${settings}${item.declared ? ` o quítal${item.kind === "vars" ? "a" : "o"} de ${declaredPath(environment)}` : ""}.`,
  };
}

const declaredPath = (environment?: string) => (environment === undefined ? "variables" : `variables.environments.${environment}`);

/** Jobs con entorno que environment-validation.yml no podrá validar. */
function environmentWarnings({ references, declared, configFile }: CheckInput): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const { scope, file, line } of references) {
    const id = scope.type === "environment" ? scope.name : scope.type;
    if (scope.type === "repository" || seen.has(id)) continue;
    seen.add(id);
    if (scope.type === "dynamic") {
      findings.push({ severity: "warning", file, line, message: "Un job elige su entorno al ejecutarse: sus variables y secretos no se pueden validar aquí.", hint: "Valida cada entorno posible con environment-validation.yml." });
    } else if (!declared.environments?.[scope.name]) {
      findings.push({
        severity: "warning",
        file: configFile,
        message: `Los jobs del entorno ${scope.name} usan variables o secretos, pero el entorno no está en variables.environments.`,
        hint: `Decláralo para validarlo con environment-validation.yml (primera referencia: ${file}:${line}).`,
      });
    }
  }
  return findings;
}
