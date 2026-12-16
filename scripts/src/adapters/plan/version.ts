/** Elección y validación de versiones, igual para runtimes y gestores de paquetes. */
import { fail, succeed, type Result } from "../../shared/result";
import { adapterError } from "./context";

export interface Version {
  version: string;
  /** De dónde salió: "config", el archivo del proyecto que la fija o "default". */
  versionSource: string;
}

interface VersionCandidates {
  configured: string | undefined;
  /** Busca la versión en los archivos del proyecto. */
  detect: () => Version | undefined;
  fallback: string;
}

/** Prioridad: configuración > archivos del proyecto > versión por defecto del adapter. */
export function chooseVersion({ configured, detect, fallback }: VersionCandidates): Version {
  if (configured) return { version: configured, versionSource: "config" };
  return detect() ?? { version: fallback, versionSource: "default" };
}

interface VersionRule {
  name: string;
  pattern: RegExp;
  hint: string;
  configKey: string;
}

export function validateVersion(chosen: Version, { name, pattern, hint, configKey }: VersionRule): Result<Version> {
  if (pattern.test(chosen.version)) return succeed(chosen);
  const message = `Versión de ${name} no válida: "${chosen.version}" (${chosen.versionSource}).`;
  return fail(adapterError(message, hint, configKey));
}
