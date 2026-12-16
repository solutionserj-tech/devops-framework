/** Lectura del reporte de coverage y del umbral configurado. */
import path from "node:path";
import { fail, succeed, type Result } from "../../shared/result";
import { adapterError, display, readJson, unitDir, type Context } from "./context";
import { findRuntime } from "./find-adapter";

export interface CoverageResult {
  metric: string;
  pct: number;
  threshold: number;
  report: string;
}

export function checkCoverage(ctx: Context): Result<CoverageResult> {
  const adapter = findRuntime(ctx);
  if (!adapter.ok) return adapter;
  const spec = adapter.value.coverage;
  if (!spec) {
    return fail(adapterError(`El adapter de ${adapter.value.name} no sabe leer reportes de coverage.`));
  }
  const threshold = ctx.config.ci?.tests?.coverage?.threshold;
  if (typeof threshold !== "number") {
    return fail(
      adapterError("La configuración no define `ci.tests.coverage.threshold`.", undefined, "ci.tests.coverage.threshold"),
    );
  }
  const report = display(ctx, spec.report);
  const data = readJson(path.join(unitDir(ctx), spec.report));
  if (!data) {
    return fail(adapterError(`No se encontró el reporte de coverage \`${report}\` (o no es JSON válido).`, spec.hint));
  }
  const pct = (data.total as Record<string, { pct?: unknown }> | undefined)?.[spec.metric]?.pct;
  if (typeof pct !== "number") {
    return fail(adapterError(`\`${report}\` no tiene \`total.${spec.metric}.pct\`.`, spec.hint));
  }
  return succeed({ metric: spec.metric, pct, threshold, report });
}
