# ADR 0003 · Cómo leen los workflows `configs/` y `adapters/`

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §09, §14
- **Jira:** SDF-12

## Contexto

Invocar un reusable workflow no descarga el repositorio del framework: el `GITHUB_WORKSPACE` es el del caller. Pero el resolver necesita `configs/` (defaults, policies, schemas) y los motores necesitan `adapters/`, en **la misma versión** que el workflow invocado.

## Decisión

Los archivos se consumen **desde la Composite Action**. Cuando el runner ejecuta `uses: solutionserj-tech/devops-framework/.github/actions/validate-config@v1`, descarga el repositorio completo en ese ref. La raíz del framework queda en:

```bash
FRAMEWORK_ROOT="$(cd "${{ github.action_path }}/../../.." && pwd)"
```

Sin token ni segundo checkout. La versión de `configs/` coincide siempre con la de la acción.

**Plan B** (solo si lo anterior deja de ser viable): `actions/checkout` del framework en un subdirectorio, con el ref recibido como input del workflow.

## Consecuencias

- Toda lectura de `configs/`, `adapters/` y `scripts/dist/` pasa por Composite Actions; los workflows nunca leen rutas del framework directamente.
- Las acciones del framework se referencian entre sí con la misma ruta relativa, nunca con `@v1` cruzado, para no mezclar versiones.
- **Validación:** la prueba de concepto se hace en SDF-24 (`validate-config`), y su self-test es el criterio de aceptación de esta decisión.
