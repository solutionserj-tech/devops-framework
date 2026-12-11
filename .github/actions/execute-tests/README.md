# `execute-tests`

Ejecuta un control de CI con el script que define el adapter. Un job por control: cada uno es un check independiente.

- **Fase:** 1 · Core
- **Jira:** SDF-25 · adapters en SDF-26
- **Origen:** §08.1

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `config` | — (obligatorio) | Output `config` de `validate-config`. |
| `working-directory` | `.` | Unidad a procesar (la `path` de la matrix). |
| `suite` | — (obligatorio) | `lint`, `unit`, `integration`, `e2e` o `coverage`. |

## Comportamiento

| `suite` | Tarea | Script de pnpm | Flag de la config |
|---|---|---|---|
| `lint` | `lint` | `pnpm run lint` | `ci.lint` |
| `unit` | `test:unit` | `pnpm run test:unit` | `ci.tests.unit` |
| `integration` | `test:integration` | `pnpm run test:integration` | `ci.tests.integration` |
| `e2e` | `test:e2e` | `pnpm run test:e2e` | `ci.tests.e2e` |
| `coverage` | `coverage` | `pnpm run coverage` | `ci.tests.coverage` |

Si el script no existe, falla sin ejecutar nada e indica que se añada o que se desactive el flag. Con `coverage`, después lee el reporte del adapter de runtime (Node: `coverage/coverage-summary.json`, formato json-summary de Istanbul) y falla si el porcentaje queda por debajo de `ci.tests.coverage.threshold` (ADR 0010). El resultado queda en el job summary.

Esta acción no decide si el control está activo: eso lo hace el `if:` del workflow.

Toda la lógica está en `scripts/dist/adapters.cjs` (fuente en `scripts/src/adapters/`); la acción solo le pasa la configuración por la variable `DEVOPS_CONFIG`.
