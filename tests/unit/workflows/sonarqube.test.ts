/**
 * sonarqube.yml y la acción sonarqube-scan (SDF-56, ADR 0017).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { frameworkRef, repoRoot } from "../resolver/helpers";

const read = (...p: string[]) => readFileSync(path.join(repoRoot, ...p), "utf8");
const workflowText = read(".github", "workflows", "sonarqube.yml");
const { on, permissions, jobs } = parse(workflowText);
const ci = parse(read(".github", "workflows", "ci.yml"));
const actionText = read(".github", "actions", "sonarqube-scan", "action.yml");
const action = parse(actionText);

interface Step {
  id?: string;
  name?: string;
  uses?: string;
  run?: string;
  if?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
}

function contractRows(section: string): string[] {
  const contract = read("docs", "contracts", "sonarqube.md");
  return [...contract.split(`## ${section}`)[1]!.split("\n## ")[0]!.matchAll(/^\| `([A-Za-z_-]+)` \|/gm)].map(([, row]) => row!).sort();
}

describe("sonarqube.yml", () => {
  const steps: Step[] = jobs.sonarqube.steps;

  it("es solo reutilizable, con permisos mínimos", () => {
    expect(Object.keys(on)).toEqual(["workflow_call"]);
    expect(permissions).toEqual({ contents: "read" });
  });

  it("acepta los inputs de ci.yml y el runner", () => {
    const { "runs-on": runsOn, sarif, ...rest } = on.workflow_call.inputs;
    expect(rest).toEqual(ci.on.workflow_call.inputs);
    expect(runsOn).toMatchObject({ type: "string", default: "ubuntu-latest" });
    expect(sarif).toMatchObject({ type: "boolean", default: false });
    expect(jobs.sonarqube["runs-on"]).toBe("${{ startsWith(inputs.runs-on, '[') && fromJSON(inputs.runs-on) || inputs.runs-on }}");
  });

  it("el token se declara y se pasa explícitamente (secrets: inherit no cruza organizaciones)", () => {
    expect(on.workflow_call.secrets).toEqual({ SONAR_TOKEN: expect.objectContaining({ required: false }) });
  });

  it("solo analiza con sonarqube.enabled", () => {
    expect(jobs.sonarqube.if).toBe("fromJSON(needs.resolve.outputs.config).sonarqube.enabled == true");
  });

  it("descarga el historial completo y prepara el proyecto como CI", () => {
    expect(steps[0]!.with).toEqual({ "fetch-depth": 0, "persist-credentials": false });
    expect(steps[1]).toEqual(ci.jobs.coverage.steps[1]);
  });

  it("ejecuta coverage antes del análisis, para enviar la cobertura (ADR 0017)", () => {
    const coverage = steps.findIndex((s) => s.run === "${{ steps.project.outputs.run }} coverage");
    const scan = steps.findIndex((s) => s.uses?.includes("/sonarqube-scan@"));
    expect(coverage).toBeGreaterThan(0);
    expect(scan).toBeGreaterThan(coverage);
    expect(steps[scan]!.uses).toBe(`solutionserj-tech/devops-framework/.github/actions/sonarqube-scan@${frameworkRef}`);
    expect(steps[scan]!.with).toMatchObject({ token: "${{ secrets.SONAR_TOKEN }}", "host-url": "${{ vars.SONAR_HOST_URL }}" });
  });

  it("el token solo llega a la acción", () => {
    expect(workflowText.match(/secrets\.SONAR_TOKEN/g)).toHaveLength(1);
  });

  it("con sarif, cada unidad deja su SARIF con un nombre válido aunque la unidad tenga '/'", () => {
    const scan = steps.find((s) => s.uses?.includes("/sonarqube-scan@"))!;
    expect(scan.with!.sarif).toBe("${{ inputs.sarif && format('{0}/sast/sast.sarif', runner.temp) || '' }}");
    const upload = steps.at(-1)!;
    expect(upload.if).toBe("inputs.sarif && !cancelled()");
    expect(upload.with).toMatchObject({ name: "sast-unit-${{ strategy.job-index }}", path: "${{ runner.temp }}/sast/sast.sarif" });
  });

  it("el job sast une los SARIF en el artifact sarif-sast que lee el gate, aunque falle el quality gate", () => {
    const sast = jobs.sast;
    expect(sast.needs).toEqual(["resolve", "sonarqube"]);
    expect(sast.if).toMatch(/^\$\{\{ !cancelled\(\) && inputs\.sarif && needs\.resolve\.result == 'success' && /);
    const steps: Step[] = sast.steps;
    expect(steps[0]!.with).toMatchObject({ pattern: "sast-unit-*" });
    expect(steps[1]!.run).toContain('jq length <<< "$MATRIX"');
    expect(steps.at(-1)!.with).toMatchObject({ name: "sarif-sast", "if-no-files-found": "error" });
  });

  it("su contrato documenta inputs, secrets y jobs", () => {
    expect(contractRows("Inputs")).toEqual(Object.keys(on.workflow_call.inputs).sort());
    expect(contractRows("Secrets")).toEqual(Object.keys(on.workflow_call.secrets).sort());
    expect(contractRows("Jobs")).toEqual(Object.keys(jobs).sort());
  });
});

describe("acción sonarqube-scan", () => {
  const steps: Step[] = action.runs.steps;
  const scan = steps.find((s) => s.uses?.startsWith("SonarSource/sonarqube-scan-action@"))!;

  it("usa la acción oficial fijada por SHA", () => {
    expect(scan.uses).toMatch(/^SonarSource\/sonarqube-scan-action@[0-9a-f]{40}$/);
    expect(actionText).toMatch(/sonarqube-scan-action@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
  });

  it("el plan nunca recibe el token", () => {
    const plan = steps.find((s) => s.id === "plan")!;
    expect(JSON.stringify(plan)).not.toContain("inputs.token");
  });

  it("el token solo llega al scanner, por entorno", () => {
    expect(scan.env).toEqual({ SONAR_TOKEN: "${{ inputs.token }}", SONAR_HOST_URL: "${{ steps.plan.outputs.host-url }}" });
    const withToken = steps.filter((s) => JSON.stringify(s).includes("inputs.token"));
    expect(withToken.map((s) => s.name)).toEqual(["Comprobar el token", "Analizar con SonarQube", "Exportar las vulnerabilidades (SAST)"]);
  });

  it("sin token falla con un mensaje que explica cómo pasarlo", () => {
    const check = steps.find((s) => s.name === "Comprobar el token")!;
    expect(check.env).toEqual({ HAS_TOKEN: "${{ inputs.token != '' }}" });
    expect(check.run).toContain("SONAR_TOKEN");
  });

  it("no analiza cuando el plan lo omite", () => {
    for (const name of ["Comprobar el token", "Analizar con SonarQube"]) expect(steps.find((s) => s.name === name)!.if).toBe("steps.plan.outputs.skip == ''");
  });

  it("el scanner deja report-task.txt donde lo lee el paso SAST", () => {
    expect(scan.with!.args).toBe("${{ steps.plan.outputs.args }} -Dsonar.working.directory=${{ runner.temp }}/sonarqube-scan");
    const sast = steps.find((s) => s.id === "sast")!;
    expect(sast.env!.REPORT_TASK).toBe("${{ runner.temp }}/sonarqube-scan/report-task.txt");
  });

  it("SAST exporta también si el quality gate falla o si no hubo análisis, pero no si el plan falló", () => {
    const sast = steps.find((s) => s.id === "sast")!;
    expect(sast.if).toBe("inputs.sarif != '' && !cancelled() && steps.plan.outcome == 'success'");
    expect(sast.env).toMatchObject({ TOKEN: "${{ inputs.token }}", SKIP: "${{ steps.plan.outputs.skip }}", OUTPUT: "${{ inputs.sarif }}" });
    expect(sast.run).toContain("scripts/dist/sonarqube-sast.cjs");
  });
});
