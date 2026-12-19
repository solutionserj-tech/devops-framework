# ADR 0018 · SAST con el análisis de SonarQube y sus vulnerabilidades en SARIF

- **Estado:** Aceptada
- **Fecha:** 2026-12-18
- **Origen:** §3.2, §13 (criterio #7)
- **Jira:** SDF-49
- **Relacionado:** [ADR 0009](0009-licencias-sast.md) (lo concreta), [ADR 0014](0014-adapters-seguridad.md), [ADR 0015](0015-security-gate.md), [ADR 0017](0017-sonarqube-cloud-y-server.md)

## Contexto

El ADR 0009 decide que el SAST use SonarQube y que haya un único análisis por ejecución. Pero el security gate solo entiende SARIF (ADR 0014), y SonarQube no genera SARIF: sus resultados se consultan en su API.

Además, Community Build no analiza pull requests (ADR 0017). Con Community, el SAST solo puede actuar en la rama principal.

## Decisión

- **`sast.yml` ejecuta el análisis de `sonarqube.yml` con `sarif: true`.** Es el mismo análisis, con el mismo coverage y el mismo quality gate. Al terminar, `sonarqube-scan` consulta en la API las vulnerabilidades abiertas de la rama o el PR analizado y las deja en el SARIF común. `sonarqube.yml` une los de todas las unidades en el artifact `sarif-sast`, que lee `security-gate.yml`.
- **Cuentan las incidencias con impacto `SECURITY`.** Su severidad pasa al SARIF: `BLOCKER` → `critical`, `HIGH` → `high`, `MEDIUM` → `medium`, y `LOW` e `INFO` → `low`. Una severidad desconocida cuenta como `high`. Los *security hotspots* no cuentan: son código pendiente de revisión, y los controla el quality gate de SonarQube.
- **El análisis se identifica por su tarea**, no por la rama: el scanner deja `report-task.txt` en `sonar.working.directory`, y su tarea (`api/ce/task`) indica la rama o el PR. Así no se leen resultados de un análisis anterior.
- **Se exporta aunque falle el quality gate.** El análisis existe, y el gate de seguridad necesita su resultado.
- **Sin análisis no hay hallazgos, pero sí resultado.** Con Community Build en un PR, el SARIF queda vacío y un aviso lo explica. Si el análisis no llegó al servidor, no hay SARIF y el gate lo indica como control sin resultado.
- **`security.yml` ejecuta `sast.yml` con `security.sast` y `sonarqube.enabled`.** Si `security.sast` está activo sin la sección `sonarqube`, avisa y no lo ejecuta. Con SAST activo, `code-quality.yml` no repite el análisis.

## Consecuencias

- Un repositorio con SonarQube tiene SAST sin otra herramienta ni otro análisis.
- Con Community Build, el SAST no bloquea un PR: la vulnerabilidad aparece en el análisis de la rama principal, después del merge. Con Cloud o Developer Edition y superiores, bloquea en el PR.
- El token debe poder leer el proyecto. En SonarQube Server, un token de análisis basta. La consulta usa la taxonomía de impactos (SonarQube Server 10.2 o posterior, y Cloud) y la autenticación `Bearer` (Server 10.0 o posterior).
- `security.yml` y `code-quality.yml` se conectan a `sast.yml` en un PR posterior a este: en un PR, los workflows anidados se ejecutan desde `main` (ADR 0003).
- `adapters/security/codeql` sigue pendiente, para cuando haya GHAS (ADR 0009).
