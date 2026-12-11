# `install-dependencies`

Instala las dependencias con el comando `install` del adapter (pnpm: `pnpm install --frozen-lockfile`). Requiere `setup-package-manager` antes.

- **Fase:** 1 · Core
- **Jira:** SDF-25 · adapters en SDF-26
- **Origen:** §08.1

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `config` | — (obligatorio) | Output `config` de `validate-config`. |
| `working-directory` | `.` | Unidad a procesar (la `path` de la matrix). |

## Comportamiento

Falla antes de instalar si falta el lockfile o el `package.json` de la unidad, con la indicación de cómo corregirlo.

Toda la lógica está en `scripts/dist/adapters.cjs` (fuente en `scripts/src/adapters/`); la acción solo le pasa la configuración por la variable `DEVOPS_CONFIG`.
