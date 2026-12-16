import { formatOutputs, writeOutputs } from "../../shared/github";
import type { Context } from "../plan";

export interface CommandOptions {
  /** Valor de --suite, sin validar. */
  suite?: string;
}

/** Contrato de todos los comandos: reciben el contexto y devuelven el código de salida. */
export type Command = (ctx: Context, options: CommandOptions) => number;

/** Publica los outputs del paso; en local los imprime. */
export function setOutputs(values: Record<string, string>): void {
  if (!writeOutputs(values)) process.stdout.write(formatOutputs(values));
}
