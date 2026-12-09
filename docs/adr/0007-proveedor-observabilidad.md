# ADR 0007 · Primer proveedor de observabilidad

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §07, §12
- **Jira:** SDF-16

## Contexto

El plan recomendaba New Relic porque es el proveedor de los ejemplos de §5 (`observability.provider`) y §6.3 (`provider: new-relic`). El equipo prefiere Grafana.

## Decisión

El primer adapter de observabilidad es **Grafana**: `adapters/observability/grafana`. New Relic pasa al alcance de la Fase 8 (Ampliación), y Grafana sale de ella.

El tipo de instancia (Grafana Cloud o self-hosted) y el backend de datos (Prometheus/Mimir, Loki, anotaciones) se concretan al iniciar la Fase 6, junto con [ADR 0006](0006-persistencia-dora.md).

## Consecuencias

- **Excepción a la regla 0.5 del plan:** los fixtures literales de §5 y §6.3 se copian con `provider: grafana` en lugar de `new-relic`. Es la única modificación, junto con el `ORG` de [ADR 0001](0001-organizacion-duena.md). Se documenta en el propio fixture.
- El schema `config.v1` debe aceptar `new-relic` como valor válido (el documento lo nombra). El resolver responde "capacidad aún no disponible en esta versión" hasta que exista su adapter.
- Criterio de salida de la Fase 6: `node-api` muestra sus cuatro métricas en **Grafana**.
- Tareas afectadas: SDF-7 (épica), SDF-77 (adapter), SDF-78 (plantilla), SDF-95 (ampliación).
