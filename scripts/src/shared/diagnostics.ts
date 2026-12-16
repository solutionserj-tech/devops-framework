/** Problema que se comunica al usuario, igual para todos los motores. */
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

type ErrorFields = Pick<Diagnostic, "keyword" | "message"> & Partial<Omit<Diagnostic, "severity">>;

/** Error con `path` y `pointer` vacíos salvo que se indiquen. */
export function errorDiagnostic(fields: ErrorFields): Diagnostic {
  return { severity: "error", path: "", pointer: "", ...fields };
}
