# `check-coverage`

Falla si la cobertura de líneas queda por debajo del umbral y deja el resultado en el job summary. No ejecuta las pruebas: lee el reporte que generó antes el script `coverage` del proyecto.

- **Fase:** 1 · Core
- **Origen:** §05 · [ADR 0010](../../../docs/adr/0010-propiedad-lint-coverage.md), [ADR 0011](../../../docs/adr/0011-adapters-en-yaml.md)

## Uso

```yaml
- run: ${{ steps.project.outputs.run }} coverage
- uses: solutionserj-tech/devops-framework/.github/actions/check-coverage@v1
  with:
    threshold: ${{ fromJSON(needs.resolve.outputs.config).ci.tests.coverage.threshold }}
```

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `threshold` | — (obligatorio) | Porcentaje mínimo de líneas cubiertas. |
| `working-directory` | `.` | Unidad a procesar (la `path` de la matrix). |

## Reporte

Usa el primero que encuentre:

| Archivo | Formato | Cómo generarlo |
|---|---|---|
| `coverage/coverage-summary.json` | json-summary de Istanbul | Jest: `--coverageReporters=json-summary`. Vitest: `coverage.reporter` incluye `"json-summary"`. |
| `coverage/coverage.json` | JSON de coverage.py | `pytest --cov --cov-report=json:coverage/coverage.json`. En `ci.yml` lo genera el propio framework. |
