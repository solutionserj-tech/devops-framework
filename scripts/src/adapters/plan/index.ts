/**
 * Motor de adapters (§08.1, SDF-25/26): traduce la configuración resuelta y los
 * manifiestos de adapters en versiones y comandos concretos. Sin efectos: lee
 * archivos, pero no ejecuta nada (eso lo hace commands/).
 */
export type { Result as Planned } from "../../shared/result";
export { unitDir, type Context, type ResolvedConfig } from "./context";
export { checkCoverage, type CoverageResult } from "./coverage";
export { planPackageManager, type CachePlan, type PackageManagerPlan } from "./package-manager";
export { planRuntime, type RuntimePlan } from "./runtime";
export { planInstall, planSuite, SUITES, type CommandPlan, type Suite } from "./suite";
