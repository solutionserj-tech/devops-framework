# DevOps Framework

Workflows reutilizables y Composite Actions de GitHub Actions para estandarizar CI, CD, seguridad, calidad, observabilidad y gobernanza en los repositorios de `solutionserj-tech`.

> **Estado:** en construcción (Fase 3 · Multi-stack). Versión actual: `v0.4.0`, con CI para Node.js (npm y pnpm), Python (pip y uv), Java (Maven) y monorepos, perfiles y estrategias de ramas. El tag `@v1` de los ejemplos llegará con `v1.0.0`; hasta entonces, usa `@v0.4.0`.

## Cómo se consume

Cada repositorio declara su configuración en `.devops/config.yml` y añade workflows hijos mínimos que llaman al framework:

```yaml
jobs:
  ci:
    uses: solutionserj-tech/devops-framework/.github/workflows/ci.yml@v1
    with:
      config-file: .devops/config.yml
```

El contrato de cada workflow está en [`docs/contracts/`](docs/contracts/). Las plantillas para copiar y la guía de adopción están en [`docs/consumer-templates/`](docs/consumer-templates/).

## Estructura

| Ruta | Contenido |
|------|-----------|
| `.github/workflows/` | Reusable workflows (planos: GitHub no admite subcarpetas) |
| `.github/actions/` | Composite Actions (`validate-config`, `setup-project`, `check-coverage`, …) |
| `configs/defaults/` | Defaults de organización, tipos de proyecto y perfiles |
| `configs/policies/` | Políticas obligatorias (no se pueden debilitar desde un repo) |
| `configs/schemas/` | Schema de `config.yml` y contratos de eventos |
| `adapters/` | Seguridad, observabilidad, despliegue y cloud (fases 4 a 6) |
| `scripts/` | Resolver de `config.yml` en TypeScript; `dist/` es el bundle versionado |
| `tests/` | Pruebas unitarias, fixtures y self-tests |
| `docs/` | Plan, ADR, contratos y plantillas de consumidor |

## Desarrollo

Requiere Node.js 20 o superior.

```bash
npm ci
npm run check          # typecheck + build de scripts/dist + pruebas
npm run lint:actions   # actionlint, si está instalado (p. ej. winget install rhysd.actionlint)
```

Si cambias `scripts/src/`, sube también el `scripts/dist/` regenerado: el CI lo comprueba (ADR 0004).

Dónde está cada cosa:

| Para cambiar… | Archivo |
|---|---|
| Los controles de CI y su orden | `.github/workflows/ci.yml` |
| Un runtime o gestor de paquetes | `.github/actions/setup-project/` |
| El umbral de coverage | `.github/actions/check-coverage/` |
| El orden de la resolución de `config.yml` | `scripts/src/resolver/resolve.ts`; cada etapa, en `resolver/stages/` |
| Las capas de precedencia | `scripts/src/resolver/stages/layers.ts` |
| La intención según evento y rama | `scripts/src/branching/strategies.ts` |
| Los mensajes de error del schema | `scripts/src/resolver/schema-messages.ts` |
| Anotaciones, outputs y job summary | `scripts/src/shared/` |

En cada PR corren dos workflows:

| Workflow | Qué comprueba |
|---|---|
| `framework-checks.yml` | Typecheck y pruebas, que `scripts/dist` corresponde a `scripts/src`, y `actionlint` sobre todos los workflows. |
| `self-test.yml` | Las Composite Actions, `ci.yml`, `code-quality.yml` con `lint.yml` y `coverage.yml`, `security.yml`, `config-validation.yml` y `variables-scan.yml` ejecutados de verdad sobre los proyectos de `tests/fixtures/projects/`, y `validate-config` con configuraciones válidas e inválidas. |

## Documentación

- [Perfiles](docs/profiles.md)
- [Estrategias de ramas](docs/branching.md)
- [Plan de implementación](docs/PLAN_IMPLEMENTACION.md)
- [Publicar una versión](docs/releasing.md)
- [Decisiones de arquitectura (ADR)](docs/adr/README.md)
- Backlog: proyecto Jira **SDF**
