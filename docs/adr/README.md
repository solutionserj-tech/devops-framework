# Architecture Decision Records

Decisiones de la **Fase 0** del [plan de implementación](../PLAN_IMPLEMENTACION.md) (épica Jira SDF-1) y las que surgen después. Cada ADR registra el contexto, la decisión y sus consecuencias, y referencia la sección de la *Propuesta técnica refinada v1.1* que la origina.

| ADR | Decisión | Estado | Jira | Bloquea |
|-----|----------|--------|------|---------|
| [0001](0001-organizacion-duena.md) | Organización dueña: `solutionserj-tech` | Aceptada | SDF-10 | publicación de `v1` |
| [0002](0002-visibilidad-y-acceso.md) | Repo público: lo consume cualquier repositorio sin configurar acceso | Aceptada | SDF-11 | Fase 1 |
| [0003](0003-lectura-configs-adapters.md) | `configs/` y `adapters/` se leen vía `github.action_path`; referencias internas fijadas en cada release | Aceptada | SDF-12 | Fase 1 |
| [0004](0004-lenguaje-scripts.md) | TypeScript compilado en un único bundle | Aceptada | SDF-13 | Fase 1 |
| [0005](0005-politicas-obligatorias.md) | Debilitar una política obligatoria **falla** | Aceptada | SDF-14 | Fase 1 |
| [0006](0006-persistencia-dora.md) | Eventos DORA en PostgreSQL, con colector y Grafana autoalojados en contenedores | Aceptada | SDF-15 | Fase 6 |
| [0007](0007-proveedor-observabilidad.md) | Primer proveedor de observabilidad: **Grafana** | Aceptada | SDF-16 | Fase 6 |
| [0008](0008-cloud-y-destino-pilotos.md) | AWS: ECS rolling + S3/CloudFront | Aceptada | SDF-17 | Fase 5 |
| [0009](0009-licencias-sast.md) | Sin GHAS: SAST con SonarQube | Aceptada | SDF-18 | Fase 4 |
| [0010](0010-propiedad-lint-coverage.md) | CI aplica lint/coverage; Code Quality añade Sonar | Aceptada | SDF-19 | Fase 4 |
| [0011](0011-adapters-en-yaml.md) | Adapters de CI en YAML (`setup-project`), sin motor propio | Aceptada | — | — |
| [0012](0012-controles-python.md) | Controles de CI en Python: comandos fijos con ruff y pytest | Aceptada | — | — |
| [0013](0013-controles-maven.md) | Controles de CI en Maven: comandos fijos con Checkstyle, Failsafe y JaCoCo | Aceptada | — | — |
| [0014](0014-adapters-seguridad.md) | Escáneres como adapters con SARIF común; Gitleaks y Trivy con la configuración del framework | Aceptada | SDF-54 | — |
| [0015](0015-security-gate.md) | El gate bloquea `critical` y `high`, y exige el resultado de los controles obligatorios | Aceptada | SDF-53 | — |
| [0016](0016-variables-sin-valores.md) | Validar variables y secretos sin leer sus valores: la presencia se evalúa en la expresión | Aceptada | SDF-57 | — |
| [0017](0017-sonarqube-cloud-y-server.md) | SonarQube Cloud y Server con el mismo workflow; el análisis ejecuta su propio coverage | Aceptada | SDF-56 | — |
| [0018](0018-sast-con-sonarqube.md) | SAST con el análisis de SonarQube: sus vulnerabilidades pasan al security gate en SARIF | Aceptada | SDF-49 | — |

## Formato

Cada ADR tiene: **Estado** (Pendiente · Aceptada · Sustituida por NNNN), **Fecha**, **Origen** (§ del documento), **Contexto**, **Decisión**, **Consecuencias**. Una decisión aceptada no se edita: se sustituye con un ADR nuevo que la referencia.
