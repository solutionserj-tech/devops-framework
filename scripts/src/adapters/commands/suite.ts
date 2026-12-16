import { EXIT, UsageError } from "../../shared/cli";
import { errorDiagnostic } from "../../shared/diagnostics";
import { appendSummary, reportErrors } from "../../shared/github";
import { checkCoverage, planSuite, SUITES, type Context, type Suite } from "../plan";
import { execute } from "../shell";
import type { Command } from "./command";

export const runBuild: Command = (ctx) => runSuite(ctx, "build");

export const runTests: Command = (ctx, { suite }) => {
  if (!isTestSuite(suite)) {
    const valid = Object.keys(SUITES).filter((name) => name !== "build");
    throw new UsageError(`--suite debe ser uno de: ${valid.join(", ")}.`);
  }
  const status = runSuite(ctx, suite);
  return status === EXIT.ok && suite === "coverage" ? enforceCoverage(ctx) : status;
};

/** `build` tiene su propio comando. */
function isTestSuite(suite: string | undefined): suite is Exclude<Suite, "build"> {
  return Boolean(suite) && suite! in SUITES && suite !== "build";
}

function runSuite(ctx: Context, suite: Suite): number {
  const plan = planSuite(ctx, suite);
  return plan.ok ? execute(plan.value, SUITES[suite].task) : reportErrors(plan.errors);
}

function enforceCoverage(ctx: Context): number {
  const coverage = checkCoverage(ctx);
  if (!coverage.ok) return reportErrors(coverage.errors);

  const { metric, pct, threshold, report } = coverage.value;
  const passed = pct >= threshold;
  const line = `Coverage (${metric}): ${pct} % · umbral ${threshold} %`;
  appendSummary(`### ${passed ? "✅" : "❌"} ${line}\n`);
  if (passed) {
    console.error(`✔ ${line}`);
    return EXIT.ok;
  }
  return reportErrors([
    errorDiagnostic({
      path: "ci.tests.coverage.threshold",
      keyword: "coverage",
      title: "Coverage por debajo del umbral",
      message: `${line}.`,
      hint: `Añade pruebas o ajusta \`ci.tests.coverage.threshold\` en .devops/config.yml. Reporte: ${report}.`,
    }),
  ]);
}
