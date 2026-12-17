# Contrato · `ci.yml`

Workflow reutilizable de integración continua (§3.1, §6.1). Fase 1 · SDF-27.

```yaml
jobs:
  ci:
    uses: solutionserj-tech/devops-framework/.github/workflows/ci.yml@v1
    with:
      config-file: .devops/config.yml
      runtime: node
      package-manager: pnpm
```

## Inputs

Todos son opcionales. Un input vacío significa **no informado** y no pisa `.devops/config.yml`. Un input informado gana a la configuración, salvo frente a una política obligatoria (ADR 0005).

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `working-directory` | string | `.` | Raíz del proyecto dentro del repositorio. |
| `runtime` | string | `""` | Sobrescribe `runtime.language`. |
| `runtime-version` | string | `""` | Sobrescribe `runtime.version`. |
| `package-manager` | string | `""` | Sobrescribe `packageManager.name`. |
| `package-manager-version` | string | `""` | Sobrescribe `packageManager.version`. |

## Outputs

| Output | Contenido |
|---|---|
| `config` | Configuración resuelta (JSON). |
| `matrix` | Unidades procesadas, `[{"name", "path"}]` (JSON). |

## Secrets

Ninguno.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Jobs

Cada control es un job independiente con su propio check (`<job> (<unidad>)`). Se ejecuta solo si su flag está activo en la configuración resuelta.

| Job | Se ejecuta si | Falla el workflow si falla |
|---|---|---|
| `resolve` | Siempre | Sí. Una configuración inválida se reporta con anotaciones en el archivo. |
| `lint` | `ci.lint.enabled` | Sí |
| `build` | `ci.build.enabled` | Sí |
| `test-unit` | `ci.tests.unit.enabled` | Solo si `ci.tests.unit.required` |
| `test-integration` | `ci.tests.integration.enabled` | Solo si `ci.tests.integration.required` |
| `test-e2e` | `ci.tests.e2e.enabled` | Solo si `ci.tests.e2e.required` |
| `coverage` | `ci.tests.coverage.enabled` | Sí, también si el porcentaje queda por debajo de `ci.tests.coverage.threshold` |

Con `workflows.ci: false`, o con un [perfil](../profiles.md) sin CI, solo corre `resolve`, que deja un aviso y una línea en el job summary. Los demás jobs aparecen como omitidos.

## Requisitos del proyecto

Combinaciones disponibles: Node.js con pnpm o npm, Python con pip o uv, y Java con Maven. Las versiones y los archivos obligatorios de cada una están en [`setup-project`](../../.github/actions/setup-project/README.md).

- **Node.js:** el `package.json` de cada unidad define los scripts de los controles activos: `lint`, `build`, `test:unit`, `test:integration`, `test:e2e` y `coverage`. El script `coverage` debe generar `coverage/coverage-summary.json` (reporter json-summary de Istanbul). Hay que subir el lockfile (`pnpm-lock.yaml` o `package-lock.json`).
- **Python:** los comandos los fija el framework ([ADR 0012](../adr/0012-controles-python.md)). El proyecto incluye `ruff`, `pytest` y `pytest-cov` entre sus dependencias y separa las pruebas en `tests/unit`, `tests/integration` y `tests/e2e`. Con uv hay que subir `uv.lock`.
- **Java:** los comandos los fija el framework ([ADR 0013](../adr/0013-controles-maven.md)) sobre Checkstyle, Surefire, Failsafe y JaCoCo. Las pruebas end-to-end van en un perfil `e2e` del `pom.xml`.

## Monorepos

Con `project.structure: monorepo`, cada control se ejecuta una vez por paquete. Los paquetes se detectan en el workspace o se declaran en `project.packages`: ver [Monorepos](../monorepo.md).

## Concurrencia

Grupo `devops-ci-<workflow hijo>-<ref>-<config-file>`: dos llamadas con configuraciones distintas no se cancelan entre sí. En pull requests, un push nuevo cancela la ejecución anterior; en pushes a ramas no se cancela.
