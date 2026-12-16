import { reportErrors } from "../../shared/github";
import { planInstall } from "../plan";
import { execute } from "../shell";
import type { Command } from "./command";

export const installDependencies: Command = (ctx) => {
  const plan = planInstall(ctx);
  return plan.ok ? execute(plan.value, "install") : reportErrors(plan.errors);
};
