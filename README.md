# DevOps Framework

Workflows reutilizables y Composite Actions de GitHub Actions para estandarizar CI, CD, seguridad, calidad, observabilidad y gobernanza en los repositorios de `solutionserj-tech`.

> **Estado:** en construcción (Fase 1 · Core). Aún no hay versión publicada.

## Cómo se consume

Cada repositorio declara su configuración en `.devops/config.yml` y añade workflows hijos mínimos que llaman al framework:

```yaml
jobs:
  ci:
    uses: solutionserj-tech/devops-framework/.github/workflows/ci.yml@v1
    with:
      config-file: .devops/config.yml
```

Las plantillas por perfil estarán en [`docs/consumer-templates/`](docs/consumer-templates/).

## Estructura

| Ruta | Contenido |
|------|-----------|
| `.github/workflows/` | Reusable workflows (planos: GitHub no admite subcarpetas) |
| `.github/actions/` | Composite Actions (`validate-config`, `setup-runtime`, …) |
| `configs/defaults/` | Defaults de organización, tipos de proyecto y perfiles |
| `configs/policies/` | Políticas obligatorias (no se pueden debilitar desde un repo) |
| `configs/schemas/` | Schema de `config.yml` y contratos de eventos |
| `adapters/` | Runtimes, package managers, seguridad, observabilidad, despliegue y cloud |
| `scripts/` | Resolver y motores en TypeScript; `dist/` es el bundle versionado |
| `tests/` | Pruebas unitarias, fixtures y self-tests |
| `docs/` | Plan, ADR, contratos y plantillas de consumidor |

## Documentación

- [Plan de implementación](docs/PLAN_IMPLEMENTACION.md)
- [Decisiones de arquitectura (ADR)](docs/adr/README.md)
- Backlog: proyecto Jira **SDF**
