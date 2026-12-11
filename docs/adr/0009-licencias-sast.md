# ADR 0009 · Licenciamiento SAST y SonarQube

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §3.2, §3.5, §13 (criterio #7)
- **Jira:** SDF-18

## Contexto

CodeQL sobre repositorios privados requiere GitHub Advanced Security (GHAS). Los consumidores pueden ser privados, aunque el framework sea público ([ADR 0002](0002-visibilidad-y-acceso.md)). El §13 solo exige que SAST quede "integrado en el catálogo".

## Decisión

- **No hay GHAS.** **SonarQube está disponible.**
- `sast.yml` usa **SonarQube** como adapter por defecto.
- `adapters/security/codeql` se entrega igualmente en el catálogo, desactivado por defecto, para cuando haya GHAS.
- `sonarqube.yml` (Code Quality) y `sast.yml` comparten el adapter `sonarqube`: un único análisis por ejecución (ver [ADR 0010](0010-propiedad-lint-coverage.md)).

## Consecuencias

- Secretos/variables a nivel organización: `SONAR_TOKEN` (secret) y `SONAR_HOST_URL` (variable).
- Sin GHAS no hay subida de SARIF a *Code scanning*: `security-gate.yml` consolida los SARIF como artifacts y en el job summary. `security-events: write` sigue en la plantilla de §6.2 para que funcione sin cambios cuando haya GHAS.
- Pendiente confirmar la edición de SonarQube: la Community Edition no analiza ramas ni PRs, solo la rama principal.
