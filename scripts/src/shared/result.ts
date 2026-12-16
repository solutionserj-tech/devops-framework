import type { Diagnostic } from "./diagnostics";

export type Failure = { ok: false; errors: Diagnostic[] };

/** Un valor o los errores que impiden obtenerlo. Los fallos internos se lanzan como excepción. */
export type Result<T> = { ok: true; value: T } | Failure;

export const succeed = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (...errors: Diagnostic[]): Failure => ({ ok: false, errors });
