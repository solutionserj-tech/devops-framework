export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

/** Capas de la precedencia de §05, de menor a mayor prioridad, más las políticas. */
export type Layer = "organization" | "project-type" | "profile" | "config" | "input" | "policy";

/** Origen de un valor de la configuración resuelta. */
export interface Source {
  layer: Layer;
  /** Ruta del archivo que aportó el valor (relativa a su repositorio). */
  file?: string;
  /** Nombre del input del workflow, cuando layer = "input". */
  input?: string;
}

export interface MatrixEntry {
  name: string;
  path: string;
}
