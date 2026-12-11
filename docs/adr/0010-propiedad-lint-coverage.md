# ADR 0010 · Propiedad de lint y coverage entre CI y Code Quality

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §11 ("propiedad de cada evento"), §5, §3.5
- **Jira:** SDF-19

## Contexto

Con los perfiles `standard` y `advanced`, CI y Code Quality están activos a la vez y ambos incluyen lint y coverage. Ejecutarlos dos veces duplica tiempo y puede producir resultados contradictorios.

## Decisión

- **CI es dueño** de lint y coverage: los ejecuta y aplica el umbral `ci.tests.coverage` (§5).
- **`code-quality.yml`** reutiliza las mismas Composite Actions (`execute-tests`, `execute-build`) y añade SonarQube y su quality gate. No vuelve a calcular lo que CI ya produjo: consume el informe de coverage como artifact de CI cuando están en el mismo run.
- Si Code Quality se ejecuta sin CI (perfil o trigger propio), ejecuta lint y coverage él mismo con las mismas acciones.

## Consecuencias

- Un solo umbral de coverage, definido en `ci.tests.coverage`.
- `lint.yml` y `coverage.yml` existen como workflows del catálogo (§3.5), pero son envoltorios finos sobre las mismas acciones.
