export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

/** Capas de la precedencia de §05, de menor a mayor prioridad, más las políticas. */
export type Layer = "organization" | "project-type" | "config" | "input" | "policy";

/** Origen de un valor de la configuración resuelta. */
export interface Source {
  layer: Layer;
  /** Ruta del archivo que aportó el valor (relativa a su repositorio). */
  file?: string;
  /** Nombre del input del workflow, cuando layer = "input". */
  input?: string;
}

export interface Diagnostic {
  severity: "error" | "warning";
  /** Ruta de la clave en notación de puntos, p. ej. "runtime.language". Vacía = raíz. */
  path: string;
  /** JSON Pointer del objeto evaluado, tal como lo reporta el validador. */
  pointer: string;
  /** Regla incumplida: palabra clave de JSON Schema, "policy", "compatibility", "yaml"… */
  keyword: string;
  message: string;
  hint?: string;
  /** Título de la anotación; por defecto, "Configuración inválida" o "Aviso de configuración". */
  title?: string;
  /** Archivo del repositorio consumidor; se usa en las anotaciones de GitHub. */
  file?: string;
  line?: number;
  col?: number;
}

export interface MatrixEntry {
  name: string;
  path: string;
}
