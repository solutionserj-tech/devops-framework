# ADR 0007 · Primer proveedor de observabilidad

- **Estado:** Aceptada
- **Fecha:** 2026-12-09 (revisada el 2026-12-15)
- **Origen:** §07, §12
- **Jira:** SDF-16

## Contexto

El plan recomendaba New Relic porque es el proveedor de los ejemplos de §5 (`observability.provider`) y §6.3 (`provider: new-relic`). El equipo prefiere Grafana.

## Decisión

El primer adapter de observabilidad es **Grafana**: `adapters/observability/grafana`. New Relic pasa al alcance de la Fase 8 (Ampliación), y Grafana sale de ella.

La instancia es **autoalojada** y lee los eventos DORA de **PostgreSQL**, según [ADR 0006](0006-persistencia-dora.md) *(concretado el 2026-12-15)*.

## Consecuencias

- **Excepción a la regla 0.5 del plan:** la plantilla de consumidor de §6.3 (`observability.yml`) se copia con `provider: grafana` en lugar de `new-relic`. Es la única modificación, junto con el `ORG` de [ADR 0001](0001-organizacion-duena.md), y se documenta en la propia plantilla.
- El `config.yml` de §5 se conserva **literal** (con `new-relic`) en `tests/fixtures/configs/valid/section-05-literal.yml`: el schema `config.v1` acepta `new-relic` porque el documento lo nombra. El resolver responde "capacidad aún no disponible en esta versión" solo cuando se ejecuta la capacidad de observabilidad con ese proveedor.
- Criterio de salida de la Fase 6: `node-api` muestra sus cuatro métricas en **Grafana**.
- Tareas afectadas: SDF-7 (épica), SDF-77 (adapter), SDF-78 (plantilla), SDF-95 (ampliación).
