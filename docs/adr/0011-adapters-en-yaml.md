# ADR 0011 · Adapters de CI como Composite Actions

- **Estado:** Aceptada
- **Fecha:** 2026-12-16
- **Origen:** §08.1
- **Relacionado:** [ADR 0003](0003-lectura-configs-adapters.md), [ADR 0004](0004-lenguaje-scripts.md), [ADR 0010](0010-propiedad-lint-coverage.md)

## Contexto

En `v0.1.0`, cada runtime y gestor de paquetes se describe en un manifiesto (`adapters/**/adapter.yml`) que interpreta un motor propio en TypeScript de unas 700 líneas. Ese motor detecta versiones, calcula la caché y ejecuta comandos, algo que ya hacen las acciones oficiales. Además, el manifiesto no basta para añadir un runtime: también hay que modificar `setup-runtime`, porque los `uses:` no admiten expresiones.

## Decisión

- El soporte de cada runtime y gestor se escribe **en YAML, en la Composite Action `setup-project`**, sobre las acciones oficiales (`actions/setup-node` y equivalentes).
- Los workflows ejecutan directamente los scripts del proyecto (`pnpm run lint`), sin motor intermedio.
- `check-coverage` aplica el umbral de coverage con un script corto, sin bundle.
- TypeScript queda para lo que GitHub Actions no ofrece: validar y resolver `.devops/config.yml`.

La migración se hace en dos PRs, porque `ci.yml` usa las acciones de `main` (ADR 0003 §3): primero se añaden las acciones nuevas y después `ci.yml` pasa a usarlas y se retiran `setup-runtime`, `setup-package-manager`, `install-dependencies`, `execute-tests`, `execute-build`, el motor y los manifiestos de runtimes y gestores.

## Consecuencias

- Mucho menos código propio que mantener. La caché y la instalación del runtime evolucionan con las acciones oficiales.
- Si falta un script del proyecto, el error es el de pnpm y no uno propio.
- Donde el ADR 0010 menciona `execute-tests` y `execute-build`, Code Quality reutilizará `setup-project` y `check-coverage`. La propiedad de lint y coverage no cambia.
- Los consumidores de `ci.yml` no tienen que cambiar nada: se mantienen sus inputs, outputs y jobs.
- Los adapters de seguridad, observabilidad y despliegue se deciden en sus fases.
