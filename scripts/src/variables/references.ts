/**
 * Referencias a `vars` y `secrets` en los workflows del repositorio (§6.4).
 * Solo se leen las expresiones: `${{ … }}` y las condiciones `if`, sin `${{ }}`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isMap, isPair, isScalar, isSeq, LineCounter, parseDocument, visit, type Node, type Scalar } from "yaml";

export type Kind = "vars" | "secrets";

/** Ámbito del job: sin entorno, un entorno concreto o uno que se decide al ejecutar. */
export type Scope = { type: "repository" } | { type: "environment"; name: string } | { type: "dynamic" };

export interface Reference {
  kind: Kind;
  /** Tal como está escrito. GitHub no distingue mayúsculas: se compara con `key`. */
  name: string;
  file: string;
  line: number;
  scope: Scope;
}

const WORKFLOWS = path.join(".github", "workflows");
const EXPRESSION = /\$\{\{([\s\S]*?)\}\}/g;
const REFERENCE = /(?<![\w.-])(vars|secrets)\s*(?:\.\s*([A-Za-z_][\w-]*)|\[\s*'([^']*)'\s*\])/g;

/** Nombre normalizado, como lo guarda GitHub. */
export const key = (name: string) => name.toUpperCase();

/**
 * Todas las referencias de .github/workflows/*.y(a)ml, relativas a `workspace`.
 * Un workflow que solo se dispara con `workflow_call` y que ningún workflow del repositorio
 * llama con `./.github/workflows/…` es para otros repositorios: sus `vars` y `secrets` son
 * de quien lo llama, no de este repositorio.
 */
export function findReferences(workspace: string): Reference[] {
  const dir = path.join(workspace, WORKFLOWS);
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir)
    .filter((file) => /\.ya?ml$/.test(file))
    .sort()
    .map((file) => ({ file, text: readFileSync(path.join(dir, file), "utf8") }));
  const called = new Set(files.flatMap(({ text }) => localCalls(text)));
  return files
    .filter(({ file, text }) => called.has(file) || !onlyCallable(text))
    .flatMap(({ file, text }) => referencesIn(text, `${WORKFLOWS.split(path.sep).join("/")}/${file}`));
}

/** Workflows del mismo repositorio que llama: `uses: ./.github/workflows/<archivo>`. */
function localCalls(text: string): string[] {
  return [...text.matchAll(/^\s*(?:-\s*)?uses:\s*["']?\.\/\.github\/workflows\/([^\s"'@]+)/gm)].map((m) => m[1]!);
}

/** Si el único disparador es `workflow_call`. Un YAML que no se puede leer cuenta como no. */
function onlyCallable(text: string): boolean {
  const doc = parseDocument(text);
  if (doc.errors.length > 0 || !isMap(doc.contents)) return false;
  const on = doc.contents.get("on", true);
  const triggers = isMap(on)
    ? on.items.map((item) => (isScalar(item.key) ? item.key.value : undefined))
    : isSeq(on)
      ? on.items.map((item) => (isScalar(item) ? item.value : undefined))
      : [isScalar(on) ? on.value : undefined];
  return triggers.length > 0 && triggers.every((trigger) => trigger === "workflow_call");
}

/** Referencias de un workflow. Un YAML que no se puede leer no aporta ninguna: lo señala GitHub. */
export function referencesIn(text: string, file: string): Reference[] {
  const lines = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lines });
  if (doc.errors.length > 0) return [];

  const scopes = jobScopes(doc.contents);
  const found: Reference[] = [];
  visit(doc, {
    Scalar(position, scalar, ancestors) {
      if (position === "key" || typeof scalar.value !== "string") return;
      const parent = ancestors.at(-1);
      const isCondition = isPair(parent) && isScalar(parent.key) && parent.key.value === "if";
      const scope = scopeOf(ancestors, scopes);
      for (const { expression, offset } of expressions(scalar, isCondition)) {
        for (const match of expression.matchAll(REFERENCE)) {
          const name = match[2] ?? match[3]!;
          if (match[1] === "secrets" && key(name) === "GITHUB_TOKEN") continue;
          found.push({ kind: match[1] as Kind, name, file, line: lineOf(scalar, offset + match.index!, lines), scope });
        }
      }
    },
  });
  return found;
}

/** Expresiones de un valor, con su posición dentro del texto del valor. */
function expressions(scalar: Scalar, isCondition: boolean): { expression: string; offset: number }[] {
  const value = scalar.value as string;
  const wrapped = [...value.matchAll(EXPRESSION)].map((m) => ({ expression: m[1]!, offset: m.index! + 3 }));
  return wrapped.length === 0 && isCondition ? [{ expression: value, offset: 0 }] : wrapped;
}

/** Línea de una posición del valor: la del escalar más los saltos de línea previos. */
function lineOf(scalar: Scalar, offset: number, lines: LineCounter): number {
  const start = lines.linePos(scalar.range![0]).line;
  const block = scalar.type === "BLOCK_LITERAL" || scalar.type === "BLOCK_FOLDED" ? 1 : 0;
  return start + block + ((scalar.value as string).slice(0, offset).match(/\n/g)?.length ?? 0);
}

/** Ámbito de cada job según su `environment`. */
function jobScopes(root: unknown): Map<Node, Scope> {
  const scopes = new Map<Node, Scope>();
  const jobs = isMap(root) ? root.get("jobs", true) : undefined;
  if (!isMap(jobs)) return scopes;
  for (const job of jobs.items) {
    if (!isMap(job.value)) continue;
    const environment = job.value.get("environment", true);
    const name = isMap(environment) ? environment.get("name", true) : environment;
    const value = isScalar(name) ? String(name.value ?? "") : "";
    scopes.set(
      job.value,
      !value ? { type: "repository" } : value.includes("${{") ? { type: "dynamic" } : { type: "environment", name: value },
    );
  }
  return scopes;
}

function scopeOf(ancestors: readonly unknown[], scopes: Map<Node, Scope>): Scope {
  for (const node of ancestors) if (!isPair(node) && scopes.has(node as Node)) return scopes.get(node as Node)!;
  return { type: "repository" };
}
