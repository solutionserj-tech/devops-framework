# Plantillas de consumidor

Una carpeta por [perfil](../profiles.md), lista para copiar en la raíz de un repositorio: `.devops/config.yml` y los workflows hijos de `.github/workflows/`.

| Perfil | CI | Security | Code Quality | Otras capacidades del perfil (todavía sin workflow) |
|---|---|---|---|---|
| [`basic`](basic/) | ✅ | ✅ | — | — |
| [`standard`](standard/) | ✅ | ✅ | ✅ | CD |
| [`advanced`](advanced/) | ✅ | ✅ | ✅ | CD, Observability, DORA |
| [`library`](library/) | ✅ | ✅ | — | Release, Artifact |
| [`infrastructure`](infrastructure/) | No la incluye | ✅, con IaC Scan | — | Infrastructure, Compliance |

Las capacidades que ningún perfil activa tienen su plantilla en [`extras/`](extras/). Hoy es solo [`variables-scan.yml`](extras/.github/workflows/variables-scan.yml): actívala con `workflows: { variables-scan: true }` y declara en `variables` los nombres que necesita el repositorio ([contrato](../contracts/variables-scan.md)).

Cada plantilla nueva llegará junto con su workflow central. Los workflows hijos de CI y Security son **idénticos a los ejemplos de la Propuesta técnica §6**, con `ORG` sustituido por `solutionserj-tech`. La Propuesta no tiene ejemplo de Code Quality: su plantilla sigue el mismo formato y los triggers del §11. Las pruebas comprueban que no se aparten de ellos, que sus triggers sean los del §11 y que no haya ejecuciones duplicadas ni circulares.

## Incorporar un repositorio

1. **Elige un perfil y copia su carpeta.** Desde la raíz de tu repositorio, con el framework clonado al lado:

   ```bash
   cp -r ../devops-framework/docs/consumer-templates/basic/. .
   ```

2. **Edita `.devops/config.yml`**: nombre y tipo del proyecto, y `runtime` y `packageManager`. El resto (lint, build, tests, coverage al 80 %…) lo aportan los defaults de la organización, del tipo de proyecto y del perfil. Cualquier clave se puede fijar explícitamente; el esquema está en `configs/schemas/config.v1.schema.json`.
3. **Ajusta las ramas** de `on:` en los workflows a las de tu repositorio. No añadas pasos ni jobs propios. Si no trabajas con `main` y ramas de trabajo, elige también tu [estrategia de ramas](../branching.md).
4. **Define los scripts** de los controles activos en `package.json`: `lint`, `build`, `test:unit` y `coverage` con los defaults; también `test:integration` en un `backend`. El script `coverage` debe generar `coverage/coverage-summary.json` (reporter json-summary de Istanbul; con Jest, `--coverageReporters=json-summary`).
5. **Sube el lockfile** (`pnpm-lock.yaml`, o `package-lock.json` con npm).
6. **Revisa los hallazgos de Security.** Bloquean los secretos, también los del historial, y las severidades `critical` y `high`. Cómo tratarlos y cómo anotar excepciones está en el [contrato](../contracts/security.md). `sast-enabled` y `container-scan-enabled` dejan un aviso: esos controles todavía no están disponibles.

El framework es público (ADR 0002): cualquier repositorio lo puede usar sin tokens ni configuración. Solo si tu repositorio u organización restringe las acciones permitidas (*Allow select actions*), añade `solutionserj-tech/devops-framework/*`.

Si algo no cuadra, el job `resolve` falla e indica el archivo, la línea y cómo corregirlo.

## Versión

Las plantillas usan `@v1`, como la Propuesta. Mientras el framework esté en `0.x`, ese tag todavía no existe: sustitúyelo por la versión exacta (por ejemplo `@v0.4.0`).
