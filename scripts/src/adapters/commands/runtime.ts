import { EXIT } from "../../shared/cli";
import { reportErrors } from "../../shared/github";
import { planRuntime } from "../plan";
import { setOutputs, type Command } from "./command";

export const setupRuntime: Command = (ctx) => {
  const plan = planRuntime(ctx);
  if (!plan.ok) return reportErrors(plan.errors);

  const { language, version, versionSource, setup } = plan.value;
  console.error(`${language} ${version} (versión tomada de: ${versionSource})`);
  setOutputs({ language, version, "version-source": versionSource, setup });
  return EXIT.ok;
};
