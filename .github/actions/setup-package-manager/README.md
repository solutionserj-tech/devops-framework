# `setup-package-manager`

Instala el gestor de paquetes y restaura su caché, según el adapter de `adapters/package-managers/<gestor>`. Requiere `setup-runtime` antes.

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
| `name` | Gestor instalado. |
| `version` | Versión instalada. |
| `cache-hit` | `'true'` si la caché coincidió con el lockfile. |

## Comportamiento

**Versión:** `packageManager.version` de la config > campo `packageManager` de `package.json` (Corepack) > `default-version` del adapter. Solo se aceptan caracteres de versión, porque se sustituye en el comando de instalación.

**Caché:** solo si existe el lockfile. La clave combina SO, gestor, versión y el hash del lockfile; con `restore-keys` se reutiliza la caché anterior cuando el lockfile cambia.

Toda la lógica está en `scripts/dist/adapters.cjs` (fuente en `scripts/src/adapters/`); la acción solo le pasa la configuración por la variable `DEVOPS_CONFIG`.
