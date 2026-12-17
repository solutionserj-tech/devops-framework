# `validate-config`

Hace checkout del repositorio caller, valida y resuelve `.devops/config.yml` y expone la configuración normalizada. Es el punto de entrada a `configs/` (ADR 0003).

- **Fase:** 1 · Core
- **Jira:** SDF-24
- **Origen:** §05, §14

## Uso

```yaml
- id: config
  uses: solutionserj-tech/devops-framework/.github/actions/validate-config@v1
  with:
    config-file: .devops/config.yml
    runtime: node
    package-manager: pnpm
```

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `config-file` | `.devops/config.yml` | Ruta relativa a la raíz del caller. |
| `runtime` | vacío | Sobrescribe `runtime.language`. |
| `runtime-version` | vacío | Sobrescribe `runtime.version`. |
| `package-manager` | vacío | Sobrescribe `packageManager.name`. |
| `package-manager-version` | vacío | Sobrescribe `packageManager.version`. |
| `sast-enabled` | vacío | Sobrescribe `security.sast`. |
| `sca-enabled` | vacío | Sobrescribe `security.sca`. |
| `secrets-enabled` | vacío | Sobrescribe `security.secrets`. |
| `container-scan-enabled` | vacío | Sobrescribe `security.container`. |
| `iac-scan-enabled` | vacío | Sobrescribe `security.iac`. |
| `working-directory` | `.` | Raíz del proyecto dentro del repositorio. Las rutas de `matrix` salen relativas a la raíz del repositorio (p. ej. `services/api`). |
| `checkout` | `true` | Usa `false` solo si el job ya hizo checkout del caller. |

Un input vacío significa **no informado**: no pisa el valor de `config.yml`. Un input informado gana a `config.yml`, salvo que lo impida una política obligatoria (ADR 0005).

## Outputs

| Output | Contenido |
|---|---|
| `config` | Configuración resuelta (JSON en una línea): defaults de organización < tipo de proyecto < perfil < `config.yml` < inputs. |
| `matrix` | Unidades a construir, `[{"name", "path"}]`, con `path` relativa a la raíz del repositorio. Es una sola, la raíz del proyecto, salvo en un [monorepo](../../../docs/monorepo.md), con una por paquete. |
| `intent` | Intención según la [estrategia de ramas](../../../docs/branching.md), p. ej. `validate` o `production-release`. Vacía si ninguna regla coincide. |

## Comportamiento

- Si la configuración es inválida, el step falla con anotaciones sobre el archivo (línea y columna) y una tabla en el job summary con cómo corregir cada error.
- Requiere Node.js 20+ en el PATH (incluido en los runners hospedados por GitHub).
- La raíz del framework se calcula como `${{ github.action_path }}/../../..`, de modo que `configs/` y `scripts/dist/` están siempre en la misma versión que la acción.
