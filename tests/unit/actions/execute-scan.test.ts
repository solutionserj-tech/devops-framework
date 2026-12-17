import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../resolver/helpers";
import { runStep } from "./helpers";

const actionDir = path.join(repoRoot, ".github", "actions", "execute-scan");
const adapter = (name: string) => path.join(repoRoot, "adapters", "security", name, "scan.sh");
const posix = (file: string) => file.split(path.sep).join("/");
const temp = () => mkdtempSync(path.join(tmpdir(), "scan-"));

interface Finding {
  file: string;
  line?: number;
  commit?: string;
  message?: string;
}
const sarif = (...findings: Finding[]) =>
  JSON.stringify({
    runs: [
      {
        tool: { driver: { name: "demo", rules: [{ id: "regla" }] } },
        results: findings.map(({ file, line = 1, commit = "", message = "hallazgo" }) => ({
          ruleId: "regla",
          ruleIndex: 0,
          message: { text: message },
          locations: [{ physicalLocation: { artifactLocation: { uri: file }, region: { startLine: line } } }],
          partialFingerprints: { commitSha: commit, email: "alguien@example.com", commitMessage: "valor-secreto" },
        })),
      },
    ],
  });

function report(files: Record<string, string>, scanPath = ".") {
  const raw = temp();
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(raw, name), content);
  const [output, summary, outputs] = ["out/demo.sarif", "summary", "outputs"].map((f) => path.join(raw, f)) as [string, string, string];
  const run = spawnSync(process.execPath, [path.join(actionDir, "report.mjs"), raw, output], {
    encoding: "utf8",
    env: { ...process.env, SCANNER: "demo", SCAN_PATH: scanPath, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: outputs },
  });
  const read = (file: string) => (existsSync(file) ? readFileSync(file, "utf8") : "");
  return { ...run, text: read(output), summary: read(summary), outputs: read(outputs) };
}

describe("execute-scan: reporte", () => {
  it("sin hallazgos deja un SARIF vacío y findings=0", () => {
    const run = report({ "a.sarif": sarif() });
    expect(run.status).toBe(0);
    expect(run.outputs).toContain("findings=0\n");
    expect(run.summary).toContain("✅ demo: sin hallazgos");
    expect(JSON.parse(run.text)).toMatchObject({ version: "2.1.0", runs: [{ results: [] }] });
  });

  it("une varios SARIF sin repetir hallazgos y conserva el commit", () => {
    const run = report({
      "1-git.sarif": sarif({ file: "a.txt", line: 3, commit: "0123456789" }),
      "2-dir.sarif": sarif({ file: "a.txt", line: 3 }, { file: "b.txt" }),
    });
    expect(run.status).toBe(0);
    expect(run.outputs).toContain("findings=2\n");
    const [result] = JSON.parse(run.text).runs;
    expect(result.tool.driver.rules).toEqual([{ id: "regla" }]);
    expect(result.results[0].partialFingerprints).toEqual({ commitSha: "0123456789" });
    expect(run.stdout).toContain("::error title=demo,file=a.txt,line=3::regla en a.txt:3 (commit 0123456)");
  });

  it("conserva dos hallazgos del mismo análisis en la misma línea: pueden ser dos paquetes", () => {
    expect(report({ "a.sarif": sarif({ file: "pom.xml" }, { file: "pom.xml" }) }).outputs).toContain("findings=2\n");
  });

  it("ordena por severidad, la guarda en el SARIF y resume el paquete", () => {
    const vulnerability = (severity: string, fixed: string) =>
      `Package: lodash\nInstalled Version: 4.17.15\nSeverity: ${severity}\nFixed Version: ${fixed}\nLink: [x](https://example.com)`;
    const run = report({
      "a.sarif": sarif({ file: "a", message: vulnerability("LOW", "") }, { file: "b", message: vulnerability("CRITICAL", "4.17.21") }),
    });
    const severities = JSON.parse(run.text).runs[0].results.map((r: { properties: { severity: string } }) => r.properties.severity);
    expect(severities).toEqual(["critical", "low"]);
    expect(run.summary).toContain("2 hallazgos (1 critical, 1 low)");
    expect(run.summary).toContain("<code>lodash 4.17.15, corregido en 4.17.21</code>");
    expect(run.summary).toContain("<code>lodash 4.17.15, sin corrección publicada</code>");
    expect(run.stdout).toMatch(/^::error .*file=b/m);
    expect(run.stdout).toMatch(/^::warning .*file=a/m);
  });

  it("descarta el mensaje y el correo del commit", () => {
    const run = report({ "git.sarif": sarif({ file: "a.txt", commit: "0123456789" }) });
    for (const text of [run.text, run.summary, run.stdout]) expect(text).not.toMatch(/valor-secreto|alguien@example/);
  });

  it("da las rutas desde la raíz del repositorio", () => {
    expect(report({ "a.sarif": sarif({ file: "src/a.txt" }) }, "apps/api").stdout).toContain("file=apps/api/src/a.txt");
  });

  it("un nombre de archivo no rompe la tabla ni crea comandos", () => {
    const run = report({ "a.sarif": sarif({ file: "a|b`<x>\n::error::falso" }) });
    expect(run.summary).toContain("<code>a&#124;b&#96;&#60;x&#62;&#10;::error::falso:1</code>");
    expect(run.stdout).not.toMatch(/^::error::falso/m);
  });

  it("limita las anotaciones y las filas", () => {
    const run = report({ "a.sarif": sarif(...Array.from({ length: 60 }, (_, i) => ({ file: "a.txt", line: i + 1 }))) });
    expect(run.stdout.match(/^::error/gm)).toHaveLength(10);
    expect(run.summary).toContain("Y 10 más");
    expect(run.outputs).toContain("findings=60");
  });

  it("falla si el escáner no dejó ningún SARIF", () => {
    expect(report({}).status).toBe(1);
  });
});

describe("execute-scan: escáner", () => {
  it.each(["otro", "../security/gitleaks", "", "git leaks"])("rechaza '%s'", (scanner) => {
    const run = runStep("execute-scan", "Ejecutar el escáner", temp(), {
      SCANNER: scanner,
      CONTROL: "",
      SCAN_PATH: ".",
      RUNNER_TEMP: posix(temp()),
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Escáner no disponible. Opciones: gitleaks trivy.");
  });
});

/** RUNNER_TEMP con la herramienta simulada ya instalada; la real se prueba en self-test.yml. */
function fakeTool(name: string, behaviour: string) {
  const runnerTemp = temp();
  const version = /^VERSION=(.+)$/m.exec(readFileSync(adapter(name), "utf8"))![1];
  const bin = path.join(runnerTemp, `${name}-${version}`);
  mkdirSync(bin);
  writeFileSync(path.join(bin, name), `#!/usr/bin/env bash\necho "args: $*"\n${behaviour}\n`);
  chmodSync(path.join(bin, name), 0o755);
  return posix(runnerTemp);
}

function scan(name: string, cwd: string, behaviour: string, control: string) {
  return spawnSync("bash", [posix(adapter(name)), posix(temp()), control], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, RUNNER_TEMP: fakeTool(name, behaviour) },
  });
}

const gitleaks = (cwd: string, behaviour = ":") => scan("gitleaks", cwd, behaviour, "secrets");

function repository() {
  const dir = temp();
  const git = (...args: string[]) => spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args]);
  git("init", "-q");
  git("commit", "-q", "--allow-empty", "-m", "inicio");
  return dir;
}

it("dos análisis del mismo control en un job no se sobrescriben", () => {
  const behaviour = `while [ "$1" != --output ]; do shift; done\necho '${sarif()}' > "$2"`;
  const env = { SCANNER: "trivy", CONTROL: "sca", SCAN_PATH: ".", RUNNER_TEMP: fakeTool("trivy", behaviour) };
  const [first, second] = [1, 2].map(() => runStep("execute-scan", "Ejecutar el escáner", temp(), env));
  expect(first!.status, first!.stdout + first!.stderr).toBe(0);
  expect(first!.outputs.sarif).toMatch(/\/sca\.sarif$/);
  expect(second!.outputs.sarif).not.toBe(first!.outputs.sarif);
});

describe("adapter gitleaks", () => {
  it("rechaza un control que no es el suyo", () => {
    expect(scan("gitleaks", repository(), ":", "sca").stdout).toContain("Opciones: secrets.");
  });

  it("analiza historial y archivos, siempre redactado y con las reglas de la organización", () => {
    const run = gitleaks(repository());
    expect(run.status, run.stdout + run.stderr).toBe(0);
    const calls = run.stdout.match(/^args: .*/gm)!;
    expect(calls.map((call) => call.split(" ")[1])).toEqual(["git", "dir"]);
    for (const call of calls) {
      expect(call).toContain("--redact");
      expect(call).toContain("--ignore-gitleaks-allow");
      expect(call).toContain("adapters/security/gitleaks/gitleaks.toml");
    }
  });

  it("falla si Gitleaks anota un error aunque termine en 0", () => {
    const run = gitleaks(repository(), 'echo "2:44PM ERR [git] fatal: ambiguous argument" >&2');
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("no pudo completar el análisis (git)");
  });

  it("falla si Gitleaks termina con error", () => {
    expect(gitleaks(repository(), "exit 1").status).not.toBe(0);
  });

  it("falla con un clon superficial: faltaría historial", () => {
    const source = repository();
    spawnSync("git", ["-C", source, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-m", "otro"]);
    const clone = path.join(temp(), "clon");
    spawnSync("git", ["clone", "-q", "--depth", "1", `file://${posix(source).replace(/^([A-Za-z]:)/, "/$1")}`, clone]);
    const run = gitleaks(clone);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("superficial");
  });

  it("falla fuera de un repositorio Git", () => {
    expect(gitleaks(temp()).stdout).toContain("No es un repositorio Git");
  });
});

describe("adapter trivy", () => {
  const trivy = (control: string, behaviour: string) => scan("trivy", temp(), behaviour, control);
  const FOUND = { sca: "INFO\\tNumber of language-specific files\\tnum=3", iac: "INFO\\tDetected config files\\tnum=12" };

  it.each([
    ["sca", "filesystem . --scanners vuln"],
    ["iac", "config ."],
  ] as const)("%s ejecuta 'trivy %s' sin leer el trivy.yaml del repositorio", (control, command) => {
    const run = trivy(control, `printf '${FOUND[control]}\\n'`);
    expect(run.status, run.stdout + run.stderr).toBe(0);
    expect(run.stdout).toContain(`args: ${command} --config `);
    expect(run.stdout).toContain("adapters/security/trivy/trivy.yaml");
    expect(run.stdout).not.toContain("::warning");
  });

  it.each(["sca", "iac"] as const)("%s avisa si no había nada que analizar", (control) => {
    const run = trivy(control, `printf '${FOUND[control].replace(/\d+$/, "0")}\\n'`);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(`::warning title=Trivy (${control})::No hay`);
  });

  it("avisa si faltan dependencias de Maven y no muestra el log de depuración", () => {
    const run = trivy("sca", `printf '${FOUND.sca}\\nX\\tDEBUG\\t[pom] a:b:1 was not found in local/remote repositories\\n'`);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("sus dependencias transitivas no se analizaron");
    expect(run.stdout).not.toContain("DEBUG");
  });

  it("falla si Trivy falla o el control no existe", () => {
    expect(trivy("sca", "exit 1").status).not.toBe(0);
    expect(trivy("otro", ":").stdout).toContain("Opciones: sca, iac.");
  });
});
