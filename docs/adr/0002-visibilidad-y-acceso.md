# ADR 0002 · Visibilidad del framework y estrategia de acceso

- **Estado:** Aceptada (revisada el 2026-12-11)
- **Fecha:** 2026-12-09
- **Origen:** §09, §14 (riesgo "Acceso al framework privado")
- **Jira:** SDF-11

## Contexto

Los consumidores necesitan invocar los reusable workflows **y** descargar las Composite Actions del framework. Desde un repositorio privado, ambas cosas solo funcionan para repositorios de la misma organización o cuenta.

La primera versión de esta decisión eligió un repositorio privado con acceso a nivel de organización. Pero los consumidores no son solo de `solutionserj-tech`: también hay repositorios de la cuenta personal del propietario, y un repositorio privado de una organización no puede compartir sus Actions con repositorios fuera de ella.

## Decisión *(revisión 2026-12-11)*

- Repositorio **público**.
- Cualquier repositorio (de la organización, de cuentas personales o de otras organizaciones) consume el framework con `uses:`, sin tokens, GitHub Apps ni la opción *Settings → Actions → Access*, que solo aplica a repositorios privados.

## Consecuencias

- **SDF-11 deja de ser necesaria:** no hay que configurar el acceso de Actions.
- **Todo el contenido es público:** código, plan, ADR, políticas y la Propuesta técnica. Nunca se versionan secretos, URLs internas, IDs de cuentas cloud ni datos de clientes. Los ejemplos usan valores ficticios.
- **PRs desde forks:** corren con un token de solo lectura y sin secrets. Los workflows del framework no usan secrets y **nunca** usan `pull_request_target` (una prueba lo impide).
- **Cualquiera puede depender de los tags:** el versionado SemVer y la fijación de referencias de la release (ADR 0003 §2) son contrato público. Un cambio incompatible exige versión mayor.
- **Consumidores con política restringida:** si un repositorio u organización consumidora limita las acciones permitidas (*Allow select actions*), debe permitir `solutionserj-tech/devops-framework/*` además de las acciones de terceros que el framework fija por SHA.
- **CodeQL:** es gratuito para el propio framework al ser público, pero no cambia [ADR 0009](0009-licencias-sast.md): los consumidores privados siguen sin GHAS.

## Verificación

El piloto de la Fase 1 (SDF-30) invoca `uses: solutionserj-tech/devops-framework/.github/workflows/ci.yml@<ref>` desde un repositorio fuera de la organización, y el workflow resuelve y descarga `validate-config`.
