/** Ejecución de los comandos de los adapters (texto del framework, no del consumidor). */
import { spawnSync } from "node:child_process";
import { escapeData } from "../shared/annotations";
import { EXIT } from "../shared/cli";
import { errorDiagnostic } from "../shared/diagnostics";
import { reportErrors } from "../shared/github";
import type { CommandPlan } from "./plan";

/** Ejecuta el comando mostrando su salida en un grupo del log. Devuelve el código de salida. */
export function execute({ command, cwd }: CommandPlan, what: string): number {
  console.log(`::group::${escapeData(`${what}: ${command}`)}`);
  const { status, signal, error } = spawnSync(command, { cwd, shell: true, stdio: "inherit" });
  console.log("::endgroup::");
  if (status === 0) return EXIT.ok;

  const reason = error ? `no se pudo ejecutar (${error.message})` : `terminó con código ${status ?? signal}`;
  return reportErrors([
    errorDiagnostic({
      keyword: "command",
      title: `Falló ${what}`,
      message: `\`${command}\` ${reason}.`,
      hint: "Revisa la salida del paso; el mismo comando se puede reproducir en local.",
    }),
  ]);
}

/** Devuelve lo que imprime el comando; si falla es un error interno. */
export function capture({ command, cwd }: CommandPlan): string {
  const { status, stdout, stderr, error } = spawnSync(command, { cwd, shell: true, encoding: "utf8" });
  if (status !== 0) throw new Error(`\`${command}\` falló: ${stderr || error?.message || status}`);
  return stdout.trim();
}
