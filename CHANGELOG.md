# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto sigue [SemVer](https://semver.org/lang/es/); los consumidores fijan el tag mayor móvil (`@v1`).

## [Unreleased]

### Added

- `sonarqube.yml`: analiza el código con SonarQube Cloud o SonarQube Server y aplica su quality gate. Se configura en la nueva sección `sonarqube` de `.devops/config.yml`. Community Build solo analiza la rama principal (SDF-56, ADR 0017).
- Composite Action `sonarqube-scan` (SDF-56). Con `sarif`, deja además las vulnerabilidades del análisis en un SARIF (SDF-49).
- `sast.yml`: análisis estático de seguridad con SonarQube. Es el mismo análisis de `sonarqube.yml`, y sus vulnerabilidades pasan a `security-gate.yml`, que bloquea las `critical` y `high` (SDF-49, ADR 0018).
- `code-quality.yml`: coordina los controles de calidad. Delega en `lint.yml` y `coverage.yml`, que ejecutan los mismos jobs que CI con las mismas acciones. Si `workflows.ci` está activo, no los repite (SDF-56, ADR 0010). Las plantillas de `standard` y `advanced` ya lo incluyen.
- `variables-scan.yml`: comprueba la convención de nombres, la presencia y las referencias de las variables y secretos que usa el repositorio, sin leer sus valores. Hay una plantilla opcional en `docs/consumer-templates/extras/` (SDF-57, ADR 0016).
- `environment-validation.yml`: comprueba que existen las variables y secretos que necesita un entorno de GitHub, sin registrar un despliegue (SDF-57).
- `config-validation.yml`: valida y resuelve `.devops/config.yml` como workflow independiente (SDF-57).
- Sección opcional `variables` en `.devops/config.yml`: nombres de las variables y secretos que necesitan el repositorio y cada entorno (SDF-57).
- Composite Action `check-variables` (SDF-57).
- `security.yml`: ejecuta los controles de seguridad activos en `.devops/config.yml` y decide si bloquean. Las plantillas de todos los perfiles ya lo incluyen (SDF-48).
- `validate-config` acepta los inputs de §6.2: `sast-enabled`, `sca-enabled`, `secrets-enabled`, `container-scan-enabled` e `iac-scan-enabled` (SDF-48).
- `secrets-scan.yml`: busca secretos en los archivos y en el historial con Gitleaks, sin mostrar sus valores, y bloquea si encuentra alguno (SDF-51).
- `sca.yml`: busca dependencias vulnerables con Trivy (SDF-50).
- `iac-scan.yml`: revisa Terraform, OpenTofu, manifiestos de Kubernetes y Dockerfiles con Trivy (SDF-52).
- `security-gate.yml`: aplica la política de severidades a los hallazgos. Bloquea con `critical` o `high`, y también si falta el resultado de un control obligatorio (SDF-53, ADR 0015).
- Composite Action `execute-scan` y adapters de Gitleaks y Trivy: cada escáner deja un SARIF normalizado (SDF-54, ADR 0014).

### Changed

- Python: el control `coverage` genera además `coverage/coverage.xml`, el formato que lee SonarQube (SDF-56).
- `variables-scan.yml` y `environment-validation.yml` no cuentan las referencias de los workflows reutilizables que solo llaman otros repositorios: sus variables y secretos son de quien los llama (SDF-57).

## [0.4.0] - 2026-12-17

Multi-stack: además de Node.js con pnpm, `ci.yml` admite npm, Python, Java y monorepos. Para actualizar basta con cambiar la versión, salvo si usas `structure: monorepo`: revisa «Changed».

### Added

- `setup-project` prepara proyectos Node.js con npm: `npm ci`, caché y versión de npm configurable (SDF-40).
- Proyectos Python con pip y uv. Los controles usan `ruff`, `pytest` y `pytest-cov`, que aporta el proyecto (SDF-42, ADR 0012).
- Proyectos Java con Maven. Los controles usan Checkstyle, Surefire, Failsafe y JaCoCo (SDF-41, ADR 0013).
- Monorepos: con `project.structure: monorepo`, `ci.yml` ejecuta cada control por paquete (`docs/monorepo.md`) (SDF-43).
- `check-coverage` lee también el reporte JSON de coverage.py (SDF-42).

### Changed

- `project.structure: monorepo` falla si no encuentra ningún paquete. Antes avisaba y ejecutaba la raíz como un único paquete: si es lo que quieres, usa `structure: single`.

### Fixed

- Un `.nvmrc` sin salto de línea final se combinaba con `.node-version` y daba una versión de Node.js incorrecta.

## [0.3.0] - 2026-12-16

Perfiles y estrategias de ramas. `framework.profile`, que hasta ahora se aceptaba sin efecto, pasa a decidir qué capacidades están activas: revisa el tuyo si lo tenías configurado.

### Added

- Perfiles `basic`, `standard`, `advanced`, `infrastructure` y `library` (`docs/profiles.md`). Aportan las capacidades iniciales de `workflows`, por encima del tipo de proyecto y por debajo de `config.yml` (SDF-32, SDF-34, SDF-38).
- Motor de ramas: output `intent` de `validate-config`, con `git-flow`, `github-flow`, `trunk-based` y reglas propias (`docs/branching.md`) (SDF-35, SDF-39).
- Plantillas de consumidor por perfil en `docs/consumer-templates/<perfil>/`, con `.devops/config.yml` incluido (SDF-37). Sustituyen a `docs/consumer-templates/ci.yml`.
- Aviso, sin fallar, cuando hay capacidades activas que esta versión del framework aún no incluye.

### Changed

- `ci.yml` deja también en el job summary que CI está desactivado (SDF-36).
- Los tipos de proyecto `library` e `infrastructure` usan por defecto su perfil (SDF-33). El perfil `infrastructure` no incluye CI: para ejecutarlo, añade `workflows: { ci: true }`.
- La política `security-baseline` impide también desactivar `workflows.security`.

## [0.2.0] - 2026-12-16

Los adapters de CI pasan a YAML sobre las acciones oficiales. Quien use `ci.yml` solo tiene que cambiar la versión; quien llame directamente a las acciones retiradas debe pasar a `setup-project`.

### Added

- Composite Actions `setup-project` (runtime, gestor de paquetes y dependencias) y `check-coverage`, en YAML sobre las acciones oficiales (ADR 0011).

### Changed

- `ci.yml` prepara cada job con `setup-project` y ejecuta directamente los scripts del proyecto. Sus inputs, outputs y jobs no cambian. Si falta un script, el error es ahora el de pnpm.
- `scripts/src` reorganizado en módulos con una sola responsabilidad. El resolver no cambia de comportamiento.

### Removed

- Composite Actions `setup-runtime`, `setup-package-manager`, `install-dependencies`, `execute-tests` y `execute-build`, sustituidas por `setup-project` y `check-coverage`.
- Motor `scripts/dist/adapters.cjs` y manifiestos de `adapters/runtimes` y `adapters/package-managers`.

## [0.1.0] - 2026-12-15

Primera versión: CI centralizado para proyectos Node.js con pnpm. En `0.x`, una versión menor puede incluir cambios incompatibles; fija la versión exacta (`@v0.1.0`). El tag `@v1` llegará con `v1.0.0`.

### Added

- Esqueleto del repositorio según §10 (SDF-20).
- Schema `configs/schemas/config.v1.schema.json` y fixtures válidos e inválidos (SDF-22).
- Resolver de `.devops/config.yml` (`scripts/dist/resolver.cjs`): validación con errores accionables, precedencia de §05 y políticas obligatorias (SDF-23).
- Composite Action `validate-config` con outputs `config` y `matrix`, y workflow `self-test` (SDF-24).
- Composite Actions `setup-runtime`, `setup-package-manager`, `install-dependencies`, `execute-tests` y `execute-build`, con el motor `scripts/dist/adapters.cjs`; coverage con umbral (SDF-25).
- Adapters `runtimes/node` y `package-managers/pnpm`, con el formato documentado en `adapters/README.md` (SDF-26).
- Workflow reutilizable `ci.yml` (`resolve` → `lint` · `build` · `test-unit` · `test-integration` · `test-e2e` · `coverage`) con su contrato en `docs/contracts/ci.md` y pruebas de contrato (SDF-27).
- Input `working-directory` en `validate-config` y `ci.yml` para proyectos en una subcarpeta del repositorio.
- Workflow `framework-checks.yml`: typecheck y pruebas, comprobación de que `scripts/dist` está al día y `actionlint` con checksum verificado (SDF-28).
- Plantilla de consumidor `docs/consumer-templates/ci.yml`, idéntica a §6.1 con `ORG` sustituido, y guía de adopción (SDF-29).
- Proyecto fixture `tests/fixtures/projects/node-pnpm` y prueba de referencias `uses:` (internas en `@main`, terceros por SHA).
- Defaults mínimos de organización y tipos de proyecto, y política `security-baseline` (SCA y secrets obligatorios).
- Script `scripts/pin-refs.mjs`, que fija las referencias internas al tag de la release, y proceso de publicación en `docs/releasing.md` (SDF-31).
- ADR de la Fase 0 en `docs/adr/` (SDF-1).

### Changed

- ADR 0006 aceptado: los eventos DORA se guardan en PostgreSQL, con el colector y Grafana autoalojados en contenedores (SDF-15). ADR 0007 concreta la instancia de Grafana.
- ADR 0002 revisado: el framework es público para que lo consuman también repositorios de cuentas personales; SDF-11 deja de ser necesaria.
- ADR 0003 revisado: las referencias internas del framework son completas (`@main`) y se fijan al tag en cada release.
- Acciones de terceros actualizadas a versiones `node24`: `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `actions/cache` v6.1.0.
