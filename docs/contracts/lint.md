# Contrato · `lint.yml`

Workflow reutilizable de lint (convenciones y análisis estático) (§3.5). Fase 4 · SDF-56.

```yaml
permissions:
  contents: read

jobs:
  lint:
    uses: solutionserj-tech/devops-framework/.github/workflows/lint.yml@v1
    with:
      config-file: .devops/config.yml
```

Ejecuta el mismo job `lint` que [`ci.yml`](ci.md), con las mismas acciones y la misma configuración ([ADR 0010](../adr/0010-propiedad-lint-coverage.md)). Sirve para ejecutar el lint sin el resto de CI. Si el repositorio ya llama a `ci.yml`, no hace falta: el lint ya lo hace CI.

## Inputs

Los mismos que [`ci.yml`](ci.md#inputs):

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `working-directory` | string | `.` | Raíz del proyecto dentro del repositorio. |
| `runtime` | string | `""` | Sobrescribe `runtime.language`. |
| `runtime-version` | string | `""` | Sobrescribe `runtime.version`. |
| `package-manager` | string | `""` | Sobrescribe `packageManager.name`. |
| `package-manager-version` | string | `""` | Sobrescribe `packageManager.version`. |

## Outputs

Ninguno.

## Secrets

Ninguno.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Jobs

| Job | Se ejecuta si | Falla el workflow si falla |
|---|---|---|
| `resolve` | Siempre | Sí. Una configuración inválida se reporta con anotaciones en el archivo. |
| `lint` | `ci.lint.enabled` | Sí |

Si `ci.lint.enabled` está desactivado, solo corre `resolve`, que deja un aviso y una línea en el job summary.

## Requisitos del proyecto

Los mismos que el job `lint` de `ci.yml`: ver [Requisitos del proyecto](ci.md#requisitos-del-proyecto). Con `project.structure: monorepo` se ejecuta una vez por paquete.
