# ADR 0012 · Controles de CI en proyectos Python

- **Estado:** Aceptada
- **Fecha:** 2026-12-16
- **Origen:** §08.1
- **Relacionado:** [ADR 0010](0010-propiedad-lint-coverage.md), [ADR 0011](0011-adapters-en-yaml.md)

## Contexto

En Node.js, `package.json` define qué hace cada control (`lint`, `test:unit`…) y `ci.yml` solo ejecuta ese script. Python no tiene un equivalente estándar: ni pip ni uv ejecutan scripts declarados en el proyecto.

## Decisión

- El framework fija **un comando por control**, en `setup-project/python.sh`:

  | Control | Comando |
  |---|---|
  | `lint` | `ruff check .` |
  | `build` | `pip wheel` o `uv build`, en `dist/` |
  | `test:unit`, `test:integration`, `test:e2e` | `pytest tests/unit`, `tests/integration`, `tests/e2e` |
  | `coverage` | `pytest tests/unit` con `pytest-cov`, en `coverage/coverage.json` (y `coverage/coverage.xml` para SonarQube, ADR 0017) |

- `ruff`, `pytest` y `pytest-cov` son **dependencias del proyecto**. Así la versión la fija el proyecto, y en local se usa la misma que en CI.
- Las opciones se configuran en los archivos habituales (`pyproject.toml`, `ruff.toml`, `pytest.ini`).
- El output `run` de `setup-project` apunta a ese script, de modo que `ci.yml` no distingue entre runtimes.
- uv, previsto para la Fase 8, se adelanta a la Fase 3. Poetry sigue en la Fase 8.

## Alternativas descartadas

- **Exigir un ejecutor de tareas** (`tox`, `nox`, `poethepoet`, Makefile): más flexible, pero añade otra herramienta a cada proyecto.
- **Declarar los comandos en `.devops/config.yml`**: permite ejecutar cualquier cosa desde la configuración y cada proyecto acabaría con controles distintos.

## Consecuencias

- Los proyectos Python deben separar sus pruebas en `tests/unit`, `tests/integration` y `tests/e2e`.
- Un control activo sin herramienta o sin pruebas falla, igual que un script ausente en Node.js.
- Un servicio que no se empaqueta debe desactivar `ci.build`.
- Si un proyecto necesita otro linter, habrá que ampliar esta decisión.
