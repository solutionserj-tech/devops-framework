# ADR 0004 · Lenguaje del resolver y de los motores

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §05, §08
- **Jira:** SDF-13

## Contexto

`scripts/` contiene el resolver de configuración, el Branching Strategy Engine y, más adelante, los motores de despliegue y DORA. Se ejecutan en runners de GitHub en cada pipeline de cada consumidor, así que el arranque debe ser rápido y sin dependencias en tiempo de ejecución.

## Decisión

- **TypeScript**, compilado en **un único bundle** por punto de entrada en `scripts/dist/` (p. ej. con `esbuild` o `@vercel/ncc`).
- Se ejecuta con el **Node que ya trae el runner** (`node "$FRAMEWORK_ROOT/scripts/dist/resolver.js"`), sin `npm install` en tiempo de ejecución.
- `scripts/dist/` se versiona en git. Un job de CI del framework comprueba que `dist/` está al día con las fuentes (build + `git diff --exit-code`).

## Consecuencias

- Tipado del modelo de configuración compartido entre resolver, schema y pruebas.
- Las pruebas de `tests/unit` corren con un runner de tests de Node (p. ej. Vitest).
- Los PRs que cambian `scripts/src` deben incluir el `dist/` regenerado.
