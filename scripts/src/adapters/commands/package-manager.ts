import { EXIT } from "../../shared/cli";
import { reportErrors } from "../../shared/github";
import { planPackageManager, unitDir, type CachePlan } from "../plan";
import { capture, execute } from "../shell";
import { setOutputs, type Command } from "./command";

export const setupPackageManager: Command = (ctx) => {
  const plan = planPackageManager(ctx, process.env.RUNNER_OS);
  if (!plan.ok) return reportErrors(plan.errors);

  const { name, version, versionSource, setupCommand, cache } = plan.value;
  const cwd = unitDir(ctx);
  console.error(`${name} ${version} (versión tomada de: ${versionSource})`);

  const status = execute({ command: setupCommand, cwd }, `instalar ${name}`);
  if (status !== EXIT.ok) return status;

  if (!cache) console.error("Sin caché: no hay lockfile todavía.");
  setOutputs({ name, version, ...cacheOutputs(cache, cwd) });
  return EXIT.ok;
};

function cacheOutputs(cache: CachePlan | undefined, cwd: string): Record<string, string> {
  if (!cache) return { cache: "false" };
  return {
    cache: "true",
    "cache-path": capture({ command: cache.pathCommand, cwd }),
    "cache-key": cache.key,
    "cache-restore-key": cache.restoreKey,
  };
}
