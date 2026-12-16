# Plantillas de consumidor

Workflows hijos listos para copiar en `.github/workflows/` de un repositorio. Son **idénticos a los ejemplos de la Propuesta técnica §6**, con `ORG` sustituido por `solutionserj-tech` (regla 0.5 del plan). Una prueba (`tests/unit/workflows/consumer-templates.test.ts`) impide que se aparten del original y comprueba que el workflow central acepta sus inputs.

| Plantilla | Origen | Workflow central | Fase |
|---|---|---|---|
| [`ci.yml`](ci.yml) | §6.1 | [`ci.yml`](../contracts/ci.md) | 1 |

Las de `security.yml` (§6.2) y `observability.yml` (§6.3) llegan con sus workflows centrales, en las fases 4 y 6. Las plantillas por perfil llegan en la Fase 2.

## Adoptar CI en un repositorio

1. **Copia** [`ci.yml`](ci.yml) a `.github/workflows/ci.yml`. Ajusta las ramas de `on:` a las del repositorio; no añadas pasos ni jobs propios.
2. **Crea `.devops/config.yml`.** El mínimo válido:

   ```yaml
   version: "1.0"
   project:
     name: mi-servicio
     type: backend          # backend | frontend | library | infrastructure
   runtime:
     language: node
   packageManager:
     name: pnpm
   ```

   El resto (lint, build, tests, coverage al 80 %…) lo aportan los defaults de la organización, del tipo de proyecto y del [perfil](../profiles.md) (`basic`, si no eliges otro). Cualquier clave se puede fijar explícitamente; el esquema está en `configs/schemas/config.v1.schema.json`.
3. **Define los scripts** de los controles activos en `package.json`: `lint`, `build`, `test:unit` y `coverage` con los defaults; también `test:integration` en un `backend`. El script `coverage` debe generar `coverage/coverage-summary.json` (reporter json-summary de Istanbul; con Jest, `--coverageReporters=json-summary`).
4. **Sube el lockfile** (`pnpm-lock.yaml`).
5. **Acceso al framework:** el repositorio del framework es público (ADR 0002). Cualquier repositorio, de la organización o de una cuenta personal, lo puede usar sin tokens ni configuración. Solo si tu repositorio u organización restringe las acciones permitidas (*Allow select actions*), añade `solutionserj-tech/devops-framework/*`.

Si algo no cuadra, el job `resolve` falla con el archivo, la línea y cómo corregirlo, y los controles indican qué script falta o qué flag desactivar.

## Versión

Las plantillas usan `@v1`, como la Propuesta. Mientras el framework esté en `0.x` (Fase 1), ese tag todavía no existe: los pilotos usan la versión exacta (por ejemplo `@v0.2.0`).
