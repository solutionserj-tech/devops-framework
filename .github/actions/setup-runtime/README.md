# `setup-runtime`

Instala el runtime y la versión que indica la configuración resuelta, según el adapter de `adapters/runtimes/<runtime>`.

- **Fase:** 1 · Core
- **Jira:** SDF-25 · adapters en SDF-26
- **Origen:** §08.1

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `config` | — (obligatorio) | Output `config` de `validate-config`. |
| `working-directory` | `.` | Unidad a procesar (la `path` de la matrix). |

## Outputs

| Output | Contenido |
|---|---|
| `language` | Runtime instalado. |
| `version` | Versión solicitada. |

## Comportamiento

**Versión:** `runtime.version` de la config > primer archivo de versión del adapter (`.nvmrc`, `.node-version`) > `default-version` del adapter.

Como un `uses:` no admite expresiones, cada runtime tiene un paso condicional fijado por SHA (Node: `actions/setup-node`). Un runtime sin adapter falla con la lista de los disponibles.

Toda la lógica está en `scripts/dist/adapters.cjs` (fuente en `scripts/src/adapters/`); la acción solo le pasa la configuración por la variable `DEVOPS_CONFIG`.
