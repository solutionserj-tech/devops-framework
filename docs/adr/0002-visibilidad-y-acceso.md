# ADR 0002 · Visibilidad del framework y estrategia de acceso

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §09, §14 (riesgo "Acceso al framework privado")
- **Jira:** SDF-11

## Contexto

Los consumidores necesitan invocar los reusable workflows **y** descargar las Composite Actions del framework. En un repositorio privado ambas cosas fallan por defecto desde otros repositorios.

## Decisión

- Repositorio **privado**.
- *Settings → Actions → General → Access*: **"Accessible from repositories in the 'solutionserj-tech' organization"**.

Esta opción habilita tanto `uses:` de workflows como la descarga de acciones, sin tokens adicionales.

## Consecuencias

- Solo los repositorios **privados o internos** de `solutionserj-tech` pueden consumir el framework. Un repositorio público de la organización no puede usar workflows de un repositorio privado.
- No hacen falta PATs ni GitHub Apps para el consumo básico.
- **Acción manual pendiente:** aplicar la configuración en GitHub (requiere rol *admin* del repositorio).

## Verificación

Self-test de la Fase 1 desde un repositorio piloto de la organización: `uses: solutionserj-tech/devops-framework/.github/workflows/ci.yml@<ref>` resuelve y descarga `validate-config`.
