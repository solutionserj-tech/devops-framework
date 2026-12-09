# ADR 0008 · Cloud y destino de los pilotos con CD

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §08.3, §12
- **Jira:** SDF-17

## Decisión

| Piloto | Cloud | Destino | Estrategia | Artefacto |
|--------|-------|---------|------------|-----------|
| `node-api` | AWS | ECS (Fargate) | `rolling` | Docker image en ECR |
| `react-frontend` | AWS | S3 + CloudFront | `static publish` | static assets (ZIP) |

## Consecuencias

- Adapters de la Fase 5: `adapters/cloud-providers/aws`, `adapters/deployments/ecs`, `adapters/deployments/static` (S3 sync + invalidación de CloudFront).
- Autenticación por **OIDC**: un rol IAM por entorno (`dev`, `qa`, `staging`, `production`), con *trust policy* restringida al repositorio y al GitHub Environment. Sin access keys.
- Infraestructura previa necesaria (fuera del framework, antes de la Fase 5): proveedor OIDC de GitHub en IAM, roles por entorno, repositorio ECR, cluster y servicio ECS, bucket S3 y distribución CloudFront por entorno.
- `static publish` no es *build once* en sentido estricto si el frontend incrusta configuración por entorno: la configuración de runtime debe inyectarse sin recompilar (p. ej. `config.json` por entorno), para cumplir §08.3.
