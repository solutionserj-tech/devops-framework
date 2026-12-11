# ADR 0006 · Persistencia del DORA Event Collector

- **Estado:** **Pendiente**
- **Fecha:** 2026-12-09 (aplazada)
- **Origen:** §07
- **Jira:** SDF-15
- **Fecha límite:** antes de iniciar la Fase 6 (épica SDF-7)

## Contexto

El §7 exige métricas DORA basadas en **eventos persistidos**, no en logs. El colector debe validar el contrato, normalizar, deduplicar por `event_id` y persistir, con trazabilidad por SHA, release y entorno.

## Opciones consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| AWS Lambda + RDS PostgreSQL | Misma cloud que los pilotos ([ADR 0008](0008-cloud-y-destino-pilotos.md)); coste bajo en reposo | Gestión de conexiones a RDS desde Lambda |
| Servicio en ECS + RDS PostgreSQL | Reutiliza el Deployment Engine; más control | Coste fijo |
| Solo el backend de observabilidad (Grafana) | Sin infraestructura propia | Acopla el dato al proveedor; contradice el riesgo "Acoplamiento a proveedor" (§14) |

**Recomendación del plan:** servicio HTTP pequeño con base de datos relacional.

## Decisión

Aplazada por decisión del equipo el 2026-12-09. No bloquea las Fases 1–5: en la Fase 5 el evento de despliegue solo se valida contra `deployment.v1` y se registra como artifact + summary.
