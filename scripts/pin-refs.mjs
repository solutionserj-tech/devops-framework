// Fija las referencias internas del framework al tag de una release (ADR 0003 §2).
//
//   node scripts/pin-refs.mjs v1.2.3 [--root <dir>]
//
// Reescribe los `uses: solutionserj-tech/devops-framework/…@main` de los workflows
// y las Composite Actions. El resultado va en el commit que se etiqueta, nunca en
// main. Proceso completo: docs/releasing.md.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const USES = /^(\s*(?:-\s+)?uses:\s*["']?solutionserj-tech\/devops-framework\/[^@\s"']+@)([^\s"'#]+)/gm;

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { root: { type: "string" } } });
const [tag] = positionals;
if (positionals.length !== 1 || !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag)) {
  fail("Uso: node scripts/pin-refs.mjs vX.Y.Z (versión exacta, p. ej. v0.1.0)");
}

const root = values.root ?? fileURLToPath(new URL("..", import.meta.url));
const workflows = path.join(root, ".github", "workflows");
const actions = path.join(root, ".github", "actions");
const files = [
  ...readdirSync(workflows).filter((f) => /\.ya?ml$/.test(f)).map((f) => path.join(workflows, f)),
  ...readdirSync(actions).map((d) => path.join(actions, d, "action.yml")).filter(existsSync),
];

// Primero se revisa todo y después se escribe: un error no deja cambios a medias.
const changes = [];
const unexpected = [];
let total = 0;
for (const file of files) {
  const name = path.relative(root, file).split(path.sep).join("/");
  const before = readFileSync(file, "utf8");
  let count = 0;
  const after = before.replace(USES, (match, prefix, ref) => {
    if (ref !== "main") {
      unexpected.push(`${name}: @${ref}`);
      return match;
    }
    count += 1;
    return prefix + tag;
  });
  if (count > 0) changes.push({ file, name, after, count });
  total += count;
}

if (unexpected.length > 0) fail(`Hay referencias internas que no están en @main:\n  ${unexpected.join("\n  ")}`);
if (total === 0) fail("No hay referencias internas que fijar.");
for (const { file, name, after, count } of changes) {
  writeFileSync(file, after);
  console.log(`${name}: ${count}`);
}
console.log(`✔ ${total} referencias fijadas a @${tag}.`);
