/** Elige el adapter que pide la configuración y explica por qué no se puede usar. */
import type { Diagnostic } from "../../shared/diagnostics";
import { fail, succeed, type Result } from "../../shared/result";
import {
  loadPackageManager,
  loadRuntime,
  MissingAdapterError,
  type PackageManagerAdapter,
  type RuntimeAdapter,
} from "../manifest";
import { adapterError, type Context } from "./context";

export function findRuntime({ config, frameworkRoot }: Context): Result<RuntimeAdapter> {
  const language = config.runtime?.language;
  if (!language) return fail(notConfigured("runtime.language", "runtime"));
  return loadAdapter("runtime.language", () => loadRuntime(frameworkRoot, language));
}

export function findPackageManager({ config, frameworkRoot }: Context): Result<PackageManagerAdapter> {
  const name = config.packageManager?.name;
  if (!name) return fail(notConfigured("packageManager.name", "package-manager"));

  const adapter = loadAdapter("packageManager.name", () => loadPackageManager(frameworkRoot, name));
  const language = config.runtime?.language;
  if (adapter.ok && language && language !== adapter.value.runtime) {
    return fail(
      adapterError(
        `\`${name}\` es un gestor de paquetes de ${adapter.value.runtime} y el runtime es \`${language}\`.`,
        "Elige un gestor de paquetes compatible con el runtime.",
        "packageManager.name",
      ),
    );
  }
  return adapter;
}

/** Un adapter inexistente es un error del proyecto; un manifiesto roto es un fallo interno y se propaga. */
function loadAdapter<T>(configKey: string, load: () => T): Result<T> {
  try {
    return succeed(load());
  } catch (err) {
    if (err instanceof MissingAdapterError) return fail(missingAdapter(err, configKey));
    throw err;
  }
}

function notConfigured(configKey: string, input: string): Diagnostic {
  return adapterError(
    `La configuración no define \`${configKey}\`.`,
    `Añade \`${configKey}\` a .devops/config.yml o informa el input \`${input}\` del workflow.`,
    configKey,
  );
}

function missingAdapter({ category, adapterName, available }: MissingAdapterError, configKey: string): Diagnostic {
  const label = category.charAt(0).toUpperCase() + category.slice(1);
  return adapterError(
    `${label} \`${adapterName}\` todavía no tiene adapter en esta versión del framework.`,
    available.length
      ? `Adapters disponibles: ${available.join(", ")}. Cambia \`${configKey}\` en .devops/config.yml o en los inputs del workflow.`
      : undefined,
    configKey,
  );
}
