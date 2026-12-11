# `execute-build`

Ejecuta el build con el script `build` del adapter (pnpm: `pnpm run build`).

- **Fase:** 1 · Core
- **Jira:** SDF-25 · adapters en SDF-26
- **Origen:** §08.1

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `config` | — (obligatorio) | Output `config` de `validate-config`. |
| `working-directory` | `.` | Unidad a procesar (la `path` de la matrix). |

## Comportamiento

Si el script no existe, falla e indica que se añada o que se desactive `ci.build`.

Toda la lógica está en `scripts/dist/adapters.cjs` (fuente en `scripts/src/adapters/`); la acción solo le pasa la configuración por la variable `DEVOPS_CONFIG`.
