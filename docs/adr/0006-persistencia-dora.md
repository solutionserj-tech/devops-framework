# ADR 0006 · Persistencia del DORA Event Collector

- **Estado:** Aceptada
- **Fecha:** 2026-12-15 (aplazada el 2026-12-09)
- **Origen:** §07
- **Jira:** SDF-15

## Contexto

El §7 exige métricas DORA basadas en **eventos persistidos**, no en logs. El colector debe validar el contrato, normalizar, deduplicar por `event_id` y persistir, con trazabilidad por SHA, release y entorno.

Grafana es el proveedor de observabilidad ([ADR 0007](0007-proveedor-observabilidad.md)), pero consulta fuentes de datos externas: no resuelve por sí solo dónde se guardan los eventos. El equipo prioriza herramientas open source y bajo coste.

## Opciones consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Contenedores autoalojados: colector + PostgreSQL + Grafana** | Open source y portable; un servidor pequeño basta para el volumen esperado | El equipo opera el servidor: copias de seguridad, actualizaciones y HTTPS |
| AWS Lambda + RDS PostgreSQL | Misma cloud que los pilotos ([ADR 0008](0008-cloud-y-destino-pilotos.md)); menos operación | Coste fijo de RDS; gestión de conexiones desde Lambda; colector más ligado a AWS |
| Servicio en ECS + RDS PostgreSQL | Reutiliza el Deployment Engine; más control | Coste fijo de cómputo y de base de datos |
| Solo el stack de Grafana (Loki, Prometheus/Mimir) | Open source; sin base de datos relacional | Loki no garantiza unicidad por `event_id` y dificulta cruzar eventos; Prometheus/Mimir guardan series numéricas, no eventos trazables por SHA |

## Decisión

**Colector HTTP + PostgreSQL + Grafana, autoalojados en contenedores en un único servidor.**

```
cd.yml → publish-dora-event → colector → PostgreSQL → Grafana
```

- **PostgreSQL** es la fuente de verdad. Una restricción única sobre `event_id` garantiza la deduplicación.
- **Grafana** solo visualiza: lee de PostgreSQL y no es el almacén de los eventos.
- **El colector** es un servicio HTTP en contenedor, sin dependencias de un proveedor cloud.

## Consecuencias

- Cambiar de proveedor de observabilidad no afecta al histórico de eventos.
- **El servidor es un punto único de fallo.** `publish-dora-event` reintenta el envío y conserva el evento como artifact para poder reenviarlo. Un fallo del colector genera un aviso, pero **no hace fallar el despliegue**.
- Los artifacts de GitHub caducan (90 días por defecto): son un respaldo temporal, no un almacén.
- El equipo se encarga de las copias de seguridad de PostgreSQL (con restauración probada), las actualizaciones y HTTPS. PostgreSQL no se expone a internet.
- Migrar a servicios gestionados sigue siendo posible: el colector es un contenedor y los datos están en PostgreSQL estándar.
- El repositorio es público ([ADR 0002](0002-visibilidad-y-acceso.md)): la URL del colector, las credenciales y los datos del servidor nunca se versionan.
- No cambia las Fases 1–5: en la Fase 5 el evento de despliegue se valida contra `deployment.v1` y se registra como artifact + summary. El envío al colector llega en la Fase 6.
- Tareas afectadas: SDF-72 (colector), SDF-73 (métricas) y SDF-77 (adapter de Grafana).

## Por concretar al iniciar la Fase 6

- **Autenticación del colector.** Propuesta: validar el token OIDC de GitHub Actions contra una lista de repositorios u organizaciones permitidos, sin secretos compartidos.
- Servidor donde se aloja.
- Retención de los eventos y frecuencia de las copias de seguridad.
