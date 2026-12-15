# ADR 0003 · Cómo leen los workflows `configs/` y `adapters/`

- **Estado:** Aceptada (revisada el 2026-12-11)
- **Fecha:** 2026-12-09
- **Origen:** §09, §14
- **Jira:** SDF-12 · validación en SDF-24

## Contexto

Invocar un reusable workflow no descarga el repositorio del framework: el `GITHUB_WORKSPACE` es el del caller. Pero el resolver necesita `configs/` (defaults, policies, schemas) y los motores necesitan `adapters/`, en **la misma versión** que el workflow invocado.

## Decisión

### 1. Los archivos del framework se leen desde la Composite Action

Cuando el runner ejecuta `uses: solutionserj-tech/devops-framework/.github/actions/validate-config@<ref>`, descarga el repositorio completo en ese ref. La raíz del framework queda en:

```bash
FRAMEWORK_ROOT="$(cd "$ACTION_PATH/../../.." && pwd)"   # ACTION_PATH = ${{ github.action_path }}
```

Sin token ni segundo checkout. La versión de `configs/`, `adapters/` y `scripts/dist/` coincide siempre con la de la acción.

**Plan B** (solo si lo anterior deja de ser viable): `actions/checkout` del framework en un subdirectorio, con el ref recibido como input del workflow.

### 2. Las referencias internas son completas y se fijan en cada release *(revisión 2026-12-11)*

Un `uses: ./…` se resuelve contra el `GITHUB_WORKSPACE`, es decir, contra **el repositorio del caller**, tanto dentro de un reusable workflow como dentro de una Composite Action. Por eso el framework no puede referenciar sus propias acciones con rutas relativas. Además, `uses:` no admite expresiones, así que el workflow tampoco puede calcular su propio ref.

- En el código fuente, todo `uses:` que apunte al framework (desde `.github/workflows/` o `.github/actions/`) usa la referencia completa **`solutionserj-tech/devops-framework/<ruta>@main`**.
- El **proceso de release** reescribe esas referencias al tag exacto (`@v1.2.3`) en el commit que se etiqueta. Los tags `vX.Y.Z` y el tag mayor móvil `v1` apuntan siempre a commits con referencias fijadas a su propia versión. Un consumidor en `@v1.2.3` nunca ejecuta acciones de otra versión.
- Una prueba de repositorio impide `uses: ./` hacia el framework y cualquier otro ref interno distinto de `@main` en el código fuente. En la release, una prueba de contrato verifica que todas apunten al tag.

### 3. Cómo se prueba cada capa

| Qué | Cómo | Cuándo |
|---|---|---|
| Composite Actions | Self-test con `uses: ./.github/actions/<acción>`: en el propio repositorio del framework, `./` sí apunta al código del PR. | En cada PR |
| Reusable workflows (orquestación) | Self-test con `uses: ./.github/workflows/<workflow>.yml`. Sus acciones internas resuelven a `@main`. | En cada PR y en cada push a `main` |
| Release completa | Pruebas de contrato y piloto sobre el commit con referencias fijadas. | Antes de mover `v1` |

## Consecuencias

- Toda lectura de `configs/`, `adapters/` y `scripts/dist/` pasa por Composite Actions; los workflows nunca leen rutas del framework directamente.
- **Limitación conocida:** en un PR que cambia a la vez el contrato de una acción y el workflow que la usa, el self-test del workflow corre contra la acción de `main` y puede fallar hasta el merge. Se mitiga separando estos cambios en dos PRs (primero la acción, compatible hacia atrás) o aceptando que el self-test de ese workflow se valide en el push a `main`.
- La release deja de ser solo "crear un tag": necesita el paso de fijación de referencias (SDF-31 para `v0.1.0`; automatizado en la Fase 7).
- **Validación (SDF-24):** el mecanismo de `action_path` está probado en local ejecutando el script de la acción contra un caller sin el framework. Confirmado en un runner real con el self-test y entre repositorios con el piloto `node-api` (SDF-30), el 2026-12-15.
