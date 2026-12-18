# Contrato · `code-quality.yml`

Workflow reutilizable que coordina los controles de calidad de código (§3.5). Fase 4 · SDF-56.

```yaml
permissions:
  contents: read

jobs:
  code-quality:
    uses: solutionserj-tech/devops-framework/.github/workflows/code-quality.yml@v1
    with:
      config-file: .devops/config.yml
```

Delega en [`lint.yml`](lint.md) y [`coverage.yml`](coverage.md). Lint y coverage son de CI ([ADR 0010](../adr/0010-propiedad-lint-coverage.md)): si la configuración tiene `workflows.ci` activo, CI ya los ejecuta y Code Quality no los repite. Solo los ejecuta él mismo con `workflows.ci: false`.

La integración con SonarQube y su quality gate (`sonarqube.yml`) se añadirá a este workflow.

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

| Job | Se ejecuta si | Workflow |
|---|---|---|
| `resolve` | Siempre. Falla si la configuración no es válida. | — |
| `lint` | `workflows.code-quality` activo y `workflows.ci` desactivado | [`lint.yml`](lint.md) |
| `coverage` | `workflows.code-quality` activo y `workflows.ci` desactivado | [`coverage.yml`](coverage.md) |

Con `workflows.code-quality: false`, o con un [perfil](../profiles.md) sin Code Quality, solo corre `resolve`, que deja un aviso. Si CI está activo, `resolve` deja una nota en el job summary que explica por qué no se ejecutan lint ni coverage.

## Concurrencia

Grupo `devops-code-quality-<workflow hijo>-<ref>-<config-file>`. En pull requests, un push nuevo cancela la ejecución anterior; en pushes a ramas no se cancela.
