# Plan de implementación — DevOps Framework Enterprise

> Fuente normativa: *Propuesta técnica refinada v1.1 (Diciembre 2026)*.
> Este plan no añade capacidades fuera del documento. Donde el documento deja algo abierto, se registra como **decisión pendiente** (sección 1) en lugar de asumirlo. Cada entregable indica entre corchetes la sección del documento que lo exige, p. ej. **[§05]**.

---

## 0. Reglas de cumplimiento del plan

1. **Trazabilidad obligatoria.** Todo archivo del framework se justifica con una sección del documento. La matriz de la sección 12 de este plan debe quedar al 100 % al cierre.
2. **Orden.** Se siguen las 7 fases del §12 del documento, respetando el orden del MVP del §15. Lo que el §15 llama "Quinto: ampliar stacks, proveedores, infraestructura y gobernanza" se agrupa en una **Fase 8 · Ampliación** para no mezclarlo con el MVP.
3. **Estructura fija.** El repositorio sigue exactamente el árbol del §10. Los reusable workflows quedan **planos** en `.github/workflows/`, porque GitHub no admite subcarpetas ahí **[§02]**.
4. **Definition of Done de cada fase:** los entregables están mergeados, las pruebas de `tests/` pasan, los repositorios piloto de la fase están en verde, la documentación de `docs/` está actualizada y hay un tag SemVer publicado **[§09, §13]**.
5. **Los ejemplos del documento funcionan tal cual.** Los workflows hijos de §6.1, §6.2 y §6.3, el `config.yml` de §5 y el bloque de perfil de §4 se copian sin cambios como *fixtures* y deben ejecutarse correctamente. Es una prueba de aceptación. Solo se admiten dos sustituciones: el `ORG` ([ADR 0001](adr/0001-organizacion-duena.md)) y, en la plantilla de §6.3, el proveedor `new-relic` → `grafana` ([ADR 0007](adr/0007-proveedor-observabilidad.md)). El `config.yml` de §5 se conserva literal.

---

## 1. Fase 0 · Decisiones previas (bloqueantes)

> Resueltas el 2026-12-09, salvo D6, resuelta el 2026-12-15. El detalle de cada una está en [`docs/adr/`](adr/README.md).

| ID | Decisión | Origen | Resolución | Estado |
|----|----------|--------|------------|--------|
| D1 | Organización dueña del repositorio. | §01 | **`solutionserj-tech`**. Las plantillas sustituyen `KUSKIQTECH` por `solutionserj-tech`. [ADR 0001](adr/0001-organizacion-duena.md) | Aceptada |
| D2 | Visibilidad del framework y estrategia de acceso. | §09, §14 | **Público** (revisado el 2026-12-11), para que lo usen también repositorios de cuentas personales. Sin configuración de acceso; SDF-11 deja de ser necesaria. [ADR 0002](adr/0002-visibilidad-y-acceso.md) | Aceptada |
| D3 | Cómo leen los workflows `configs/` y `adapters/` del framework. | §09, §14 | Desde la Composite Action vía `${{ github.action_path }}/../../..`. Plan B: `actions/checkout` del framework. Referencias internas completas (`@main`), fijadas al tag en cada release. Se valida en SDF-24. [ADR 0003](adr/0003-lectura-configs-adapters.md) | Aceptada |
| D4 | Lenguaje del resolver y de los motores (`scripts/`). | §05, §08 | **TypeScript** compilado en un único bundle (`scripts/dist/`, versionado) y ejecutado con el Node del runner. [ADR 0004](adr/0004-lenguaje-scripts.md) | Aceptada |
| D5 | Qué hacer cuando un repositorio intenta debilitar una política obligatoria. | §05, §09 | **Fallar** con error accionable: clave, valor permitido y política. [ADR 0005](adr/0005-politicas-obligatorias.md) | Aceptada |
| D6 | Persistencia del DORA Event Collector. | §07 | **PostgreSQL**, con el colector y Grafana autoalojados en contenedores. Grafana solo visualiza. [ADR 0006](adr/0006-persistencia-dora.md) | Aceptada |
| D7 | Primer proveedor de observabilidad. | §07, §12 | **Grafana**. New Relic pasa a la Fase 8. Excepción a la regla 0.5 para los ejemplos de §5 y §6.3. [ADR 0007](adr/0007-proveedor-observabilidad.md) | Aceptada |
| D8 | Cloud y destino de los pilotos con CD. | §08.3, §12 | **AWS**: `node-api` → ECS rolling; `react-frontend` → **S3 + CloudFront**. OIDC con un rol por entorno. [ADR 0008](adr/0008-cloud-y-destino-pilotos.md) | Aceptada |
| D9 | Licenciamiento para SAST y SonarQube. | §3.2, §3.5 | **Sin GHAS, con SonarQube.** SAST arranca con SonarQube; el adapter CodeQL queda en el catálogo, desactivado. [ADR 0009](adr/0009-licencias-sast.md) | Aceptada |
| D10 | Responsable de lint y coverage cuando están activos CI y Code Quality a la vez. | §11 | CI ejecuta y aplica el umbral; `code-quality.yml` reutiliza las acciones y añade SonarQube. [ADR 0010](adr/0010-propiedad-lint-coverage.md) | Aceptada |

---

## 2. Convenciones transversales (aplican desde la Fase 1)

| Tema | Regla | Origen |
|------|-------|--------|
| Permisos | Cada workflow y cada job declara `permissions` mínimos y parte de `contents: read`. Los permisos se conceden en el **caller**: los workflows llamados no pueden ampliarlos. | §09, §14 |
| Acciones de terceros | Fijadas por **SHA completo**, con un comentario de la versión. Se actualizan mediante un proceso automatizado (Fase 7). | §09 |
| Secretos | Nunca se imprimen valores; se usa `::add-mask::` para todo lo derivado. Los hallazgos se reportan enmascarados. | §6.4, §14 |
| Cloud | OIDC (`id-token: write` solo en jobs de despliegue). Sin credenciales estáticas de larga duración. | §09 |
| Entornos | GitHub Environments `dev`, `qa`, `staging` y `production`, con secretos y aprobaciones separados por entorno. | §08.3, §09 |
| Concurrencia | `concurrency` por workflow + ref (y por entorno en CD). Filtros de rutas donde aplique. | §11 |
| Contratos | Cada reusable workflow documenta inputs, outputs, secrets y permisos requeridos en `docs/contracts/<workflow>.md`, verificado por una prueba de contrato. | §03, §12 |
| Inputs y precedencia | Los inputs que participan en la precedencia deben distinguir "no informado" de "false". Se validan con los ejemplos literales de §6 (regla 0.5). | §05 |
| Versionado | SemVer (`v1.2.3`) + tag mayor móvil `v1`. Los consumidores usan `@v1`, como en §6. Cada versión publica changelog, compatibilidad y deprecaciones. | §09, §14 |
| Limitación técnica | En un `uses:` no se pueden usar expresiones. Los adapters de runtime se resuelven con pasos condicionales (`if:`) dentro de la Composite Action, y cada paso apunta a una acción fijada por SHA. | §08.1 |

---

## 3. Fase 1 · Core

**Objetivo [§12]:** primer CI centralizado y funcional.

### Entregables

- **Esqueleto del repositorio** con el árbol exacto del §10: `.github/workflows`, `.github/actions/*` (11 acciones), `configs/{defaults,policies,schemas}`, `adapters/{runtimes,package-managers,security,observability,deployments,cloud-providers}`, `scripts/`, `tests/` y `docs/`.
- **Protección mínima temporal de `main`** (PR obligatorio) mientras llega la Fase 7 **[§09]**.
- **`configs/schemas/config.v1.schema.json`**: cubre todas las claves del ejemplo de §5:
  - `version`
  - `project.{name,type,structure}`
  - `framework.{version,profile}`
  - `runtime.{language,version}`
  - `packageManager.{name,version}`
  - `branching.strategy`
  - `ci.{lint,build,tests.{unit,integration,e2e,coverage}}`
  - `security.*`
  - `deployment.*`
  - `observability.*`
  - y el bloque `workflows:` de §4.
- **`scripts/resolver`**, que hace lo siguiente **[§05]**:
  1. Valida `.devops/config.yml` del caller contra el schema y emite errores accionables: ruta de la clave, valor recibido, valores permitidos y archivo/línea.
  2. Combina la configuración según la precedencia de §5: `organization defaults < project-type defaults < .devops/config.yml < inputs explícitos`.
  3. Aplica `configs/policies/`: las políticas obligatorias no se pueden debilitar (D5).
  4. Emite una configuración normalizada en JSON como output.
- **Composite Action `validate-config`**: hace checkout explícito del repositorio caller, ejecuta el resolver y expone outputs (`config`, `matrix` y, desde la Fase 2, `intent`) **[§05, §14]**.
- **Composite Actions** `setup-project` (runtime, gestor de paquetes y dependencias) y `check-coverage`. Sustituyen a las cinco acciones de `v0.1.0` ([ADR 0011](adr/0011-adapters-en-yaml.md)).
- **Primera combinación soportada**, Node.js con pnpm, en `setup-project`. `ci.yml` ejecuta los scripts `lint`, `test:unit`, `test:integration`, `test:e2e`, `build` y `coverage` del proyecto **[§08.1]**.
- **Reusable `ci.yml`** con estos jobs: `resolve` → `lint` · `build` · `test-unit` · `test-integration` · `test-e2e` · `coverage`.
  - Cada job es **independiente y condicionado** por la configuración, de modo que cada uno produce un resultado diferenciado **[§13]**.
  - Inputs `config-file`, `runtime` y `package-manager`, como en §6.1.
- **Pruebas:**
  - `tests/unit` (resolver y schema);
  - `tests/fixtures/configs` (válidos e inválidos, incluido el YAML literal de §5);
  - `tests/fixtures/projects/node-pnpm`;
  - un self-test que invoca las Composite Actions (`uses: ./.github/actions/...`) y `ci.yml` (`uses: ./.github/workflows/ci.yml`); las referencias internas de `ci.yml` resuelven a `@main` (ADR 0003 §2);
  - una prueba que exige referencias internas completas con `@main` y terceros fijados por SHA;
  - `actionlint` sobre todos los workflows.
- **Plantilla de consumidor** de `ci.yml`, idéntica a §6.1. Desde la Fase 2, en `docs/consumer-templates/<perfil>/`.
- **Piloto `node-api`** consumiendo CI.
- **Tag** `v0.1.0`, en un commit con las referencias internas fijadas a `@v0.1.0` (ADR 0003 §2).

### Criterios de salida

- `node-api` ejecuta CI llamando al workflow central sin copiar lógica.
- Un `config.yml` inválido falla en `resolve` con un mensaje accionable.
- Un input explícito gana sobre `config.yml`, salvo frente a una política obligatoria.

---

## 4. Fase 2 · Perfiles

**Objetivo [§12]:** onboarding repetible de repositorios.

### Entregables

- **Los 5 perfiles** en `configs/defaults/profiles/`. Contenido según §4:

  | Perfil | Workflows |
  |--------|-----------|
  | `basic` | CI, Security |
  | `standard` | CI, CD, Security, Code Quality |
  | `advanced` | + Observability, DORA |
  | `infrastructure` | Infrastructure, Security, IaC Scan, Compliance |
  | `library` | CI, Security, Release, Artifact |

- **Defaults** en `configs/defaults/`:
  - `organization.yml`
  - `project-types/` (backend, frontend, library, infrastructure)
- **Lógica de perfil en el resolver.** El perfil aporta los valores iniciales, el bloque `workflows:` los ajusta y las políticas prevalecen **[§4, "Reglas de los perfiles"]**.
- **Branching Strategy Engine** (`scripts/`, expuesto como output `intent` de `validate-config`) con las cuatro estrategias del §8.2 y sus intents:

  | Estrategia | Intents |
  |------------|---------|
  | Git Flow | `validate`, `integrate`, `release-candidate`, `production-release`, `hotfix` |
  | GitHub Flow | `validate`, `production-release` |
  | Trunk Based | `validate`, `integrate`, `release` |
  | Custom | Patrones e intents declarados en la configuración |

- **Activación independiente.** Si un workflow hijo existe pero su capacidad está desactivada en la configuración, el central termina en estado *skipped* con un aviso en el summary. Así, cada responsabilidad se habilita o deshabilita por separado **[§13]**.
- **Plantillas de consumidor por perfil** en `docs/consumer-templates/<perfil>/`, con los triggers de la tabla del §11. Cada workflow hijo se añade cuando existe su workflow central. Una prueba verifica que no hay triggers duplicados ni ejecuciones circulares **[§4]**.
- **`docs/profiles.md`**: describe los perfiles y la política de versionado de perfiles, con el changelog de cambios entre versiones **[§4]**.
- **Pruebas** de precedencia (matriz de casos perfil × config × input × política) y del motor de branching (evento + rama → intent).

### Criterios de salida

- Un repositorio nuevo se incorpora copiando las plantillas de su perfil y un `config.yml` mínimo.
- Las combinaciones de precedencia están cubiertas por pruebas.

> Nota: los perfiles `infrastructure` y `library` referencian workflows que se entregan en fases posteriores (5, 7 y 8). El resolver informa "capacidad aún no disponible en esta versión" en vez de fallar.

---

## 5. Fase 3 · Multi-stack

**Objetivo [§12]:** adapters validados con los pilotos.

### Entregables

- **Adapters** bajo un contrato común (runtime y package manager son dimensiones separadas) **[§08.1]**:
  - Node.js con **pnpm** y **npm**. npm lo necesita el piloto `react-frontend`.
  - Java con **Maven**.
  - Python con **pip** y **uv** (uv adelantado desde la Fase 8, ADR 0012). Poetry queda para la Fase 8.
- **Monorepo básico [§08.1]:**
  - Modo `single package`.
  - Modo `matrix por paquete`: `resolve` emite la lista de paquetes (detectada desde el workspace o declarada en la configuración) y el resto de jobs usan `strategy.matrix: ${{ fromJSON(...) }}`.
  - La ejecución selectiva por cambios se pospone a la Fase 8, como permite el documento.
- **Fixtures** `tests/fixtures/projects/{java-maven,python-pip,python-uv,node-npm,pnpm-workspace}` y self-tests por stack.
- **Pilotos [§12]:**
  - `java-api`: Maven, tests de integración y coverage.
  - `react-frontend`: npm, lint y build. El despliegue llega en la Fase 5.
  - `node-monorepo`: workspace pnpm y matrix.

### Criterios de salida

- CI pasa en verde en los cuatro pilotos.
- Se cumple el criterio §13 "CI soporta Node.js/pnpm y Java/Maven".

---

## 6. Fase 4 · Quality + Security

**Objetivo [§12]:** controles de calidad y seguridad como workflows independientes **[§15, Segundo]**.

### Entregables — Security (§3.2, §6.2)

- **`security.yml`** (coordinador). Inputs: `sast-enabled`, `sca-enabled`, `secrets-enabled`, `container-scan-enabled` e `iac-scan-enabled`. Delega en:
  - **`sast.yml`**: SonarQube por defecto (D9, sin GHAS). El adapter CodeQL queda en el catálogo, desactivado.
  - **`sca.yml`**: Trivy filesystem o Snyk.
  - **`secrets-scan.yml`**: Gitleaks, sobre los archivos y el historial, con salida enmascarada.
  - **`iac-scan.yml`**: Terraform, OpenTofu y manifiestos.
- **`security-gate.yml`**: consolida los SARIF y hallazgos y aplica `configs/policies/security.yml` (umbrales por severidad).
- **Composite Action `execute-scan`** + `adapters/security/{codeql,sonarqube,trivy,snyk,gitleaks}`.
- **Política obligatoria por defecto:** SCA y secrets no se pueden desactivar localmente **[§13, §09]**.

### Entregables — Code Quality (§3.5)

- **`code-quality.yml`** (coordinador), que delega en:
  - **`lint.yml`**
  - **`coverage.yml`**: umbral mínimo.
  - **`sonarqube.yml`**: quality gate.
- Todos reutilizan las acciones de la Fase 1, sin lógica duplicada (D10).

### Entregables — Variables (§3.4, §6.4)

- **`variables-scan.yml`**: valida nombres, convenciones, presencia y referencias inexistentes, sin imprimir valores.
- **`environment-validation.yml`**: comprueba las variables requeridas por entorno, solo su presencia.
- **`config-validation.yml`**: expone el resolver como workflow independiente.

### Pruebas y plantillas

- Fixtures con un secreto falso, una dependencia vulnerable y Terraform inseguro. Cada control debe detectar su caso.
- Prueba de que el gate bloquea por política.
- Plantilla `security.yml` idéntica a §6.2 (`contents: read` + `security-events: write`). También plantillas de `code-quality.yml` y `variables-scan.yml`.

### Criterios de salida

- Security y Code Quality se ejecutan por separado en `node-api` y `java-api`.
- Un repositorio no puede apagar una política obligatoria.

---

## 7. Fase 5 · CD + Artifacts

**Objetivo [§12]:** entrega desacoplada del despliegue. *Build once*: el mismo artefacto se promueve entre Dev, QA, Staging y Production **[§08.3]**.

### Entregables

- **`artifact.yml`**: construye una sola vez y aplica un etiquetado inmutable (SHA + SemVer), metadatos (SHA, versión, digest, procedencia), almacenamiento y promoción **[§3.1]**.
  - Composite Action **`publish-artifact`**.
  - Tipos: Docker image, ZIP, static assets, binary y package **[§08.3]**.
- **Contenedores:** `container-build.yml`, `container-publish.yml` y **`container-scan.yml`**, que escanea la imagen construida antes de publicarla **[§3.2, §3.6]**.
- **`sbom.yml`**: SBOM asociado al artefacto **[§3.2]**.
- **`cd.yml` [§3.1]:**
  1. Descarga el artefacto por ID o digest, sin recompilar, y verifica que el digest coincide con el validado.
  2. Se autentica por OIDC.
  3. Despliega con la Composite Action **`deploy-artifact`**.
  4. Ejecuta health checks y smoke tests.
  - Separación por GitHub Environment, con aprobaciones en `production`.
- **Deployment Engine** con dimensiones independientes **[§08.3]**: `adapters/cloud-providers/aws`, `adapters/deployments/{ecs,static}` (static = S3 + invalidación de CloudFront, D8) y las estrategias `rolling` y `static publish`.
- **`health-check.yml`** **[§3.3]**.
- **`rollback.yml`**: selecciona la última versión estable, hace el rollback controlado y valida después **[§3.1]**.
- **`release.yml`**: SemVer, changelog, tags, GitHub Release y publicación de paquetes. Es el perfil `library` **[§3.1]**.
- **Contrato neutral de evento** `configs/schemas/events/deployment.v1.json` (campos del ejemplo de §7 + `event_id` para deduplicar).
  - Composite Action **`publish-dora-event`**, invocada **desde el propio `cd.yml`** **[§6.3 nota, §13]**.
  - En esta fase el evento se valida y se registra (artifact + summary). El envío al colector llega en la Fase 6.
- **Pilotos:**
  - `node-api`: ECS rolling en dev → staging → production.
  - `react-frontend`: static publish en S3 + CloudFront.

### Criterios de salida

- El digest desplegado en `production` es idéntico al que se construyó y validó en CI.
- El rollback funciona.
- Cada despliegue emite un evento que valida contra el schema.

> En este punto se cumplen todos los criterios de aceptación del MVP del §13 (ver sección 10).

---

## 8. Fase 6 · DORA + Observability

**Objetivo [§12]:** métricas de entrega trazables y basadas en eventos persistidos, no en logs **[§07]**.

### Entregables

- **Contratos de evento** en `configs/schemas/events/`: `deployment`, `change` (commit/PR, merge timestamp, SHA), `release` e `incident` (detección, recuperación y deployment relacionado). Son la información que necesita cada métrica según la tabla del §7.
- **DORA Event Collector** (contenedor autoalojado con PostgreSQL, D6). Valida el contrato, normaliza, deduplica por `event_id` y persiste.
- **DORA Metrics Engine.** Calcula las cuatro métricas y agrega por repositorio, equipo, producto y organización:
  - Deployment Frequency
  - Lead Time for Changes
  - Change Failure Rate
  - Failed Deployment Recovery Time
- **Workflows:**
  - `deployment-events.yml`
  - `incident-events.yml`: se dispara manualmente o desde la herramienta de incidentes.
  - `dora-metrics.yml`: publica, agrega y consulta.
  - `observability.yml`: inputs `provider`, `environment`, `collect-deployment-events` y `collect-dora-metrics`, como en §6.3.
  - `monitoring-config.yml`.
- **Validación de `workflow_run` [§6.3]:** `observability.yml` verifica el repositorio, el SHA, el entorno y la conclusión del run de CD. Es un mecanismo **complementario**: la fuente primaria es el evento emitido por `cd.yml`.
- **Adapter** `adapters/observability/grafana` (D7).
- **Plantilla** `observability.yml` idéntica a §6.3, con `provider: grafana` (D7).
- **Pruebas:**
  - Contrato de eventos (válidos e inválidos).
  - Deduplicación.
  - Cálculo de las métricas sobre un dataset fijo con resultados esperados.

### Criterios de salida

- `node-api` muestra sus cuatro métricas en Grafana.
- Las métricas se pueden reconstruir desde la persistencia con trazabilidad por SHA, release y entorno.

---

## 9. Fase 7 · Governance

**Objetivo [§12]:** operación sostenible.

### Entregables

- **Protección del repositorio central [§09]:** `CODEOWNERS`, rulesets de rama y revisiones obligatorias. Sustituye la protección temporal de la Fase 1.
- **Actualización de acciones de terceros:** proceso automatizado (Dependabot o Renovate) que mantiene la fijación por SHA **[§09]**.
- **Proceso de release del framework:**
  - SemVer y changelog.
  - Matriz de compatibilidad.
  - Política de deprecación (`docs/deprecation-policy.md`).
  - Pruebas de contrato obligatorias antes de mover el tag `v1` **[§09, §14]**.
- **Workflows §3.7:**
  - `repository-governance.yml`
  - `branch-protection.yml`
  - `workflow-validation.yml`: valida los hijos del consumidor (versión `@vN`, permisos mínimos, sin lógica embebida).
  - `framework-update.yml`: abre PRs de actualización de versión en los consumidores.
  - `compliance.yml`
  - `notifications.yml` + Composite Action **`notify`**.
- **Workflows §3.4 restantes:** `config-drift.yml` y `permissions-audit.yml`.
- **`license-scan.yml`** (§3.2), conectado con `compliance.yml`.
- **Documentación completa en `docs/`:**
  - arquitectura
  - contratos por workflow
  - guía de onboarding
  - perfiles
  - referencia del schema
  - troubleshooting

### Criterios de salida

- `v1.0.0` publicada con changelog.
- Todos los pilotos en `@v1`.
- `workflow-validation` en verde en los cuatro pilotos.

---

## 10. Fase 8 · Ampliación (§15 "Quinto")

Post-MVP. Se prioriza según la demanda.

| Área | Alcance | Origen |
|------|---------|--------|
| Infraestructura | `infrastructure.yml`, `terraform-plan.yml`, `terraform-apply.yml` (aplicación aprobada), `terraform-destroy.yml` (protecciones y aprobaciones), `infrastructure-drift.yml`, `kubernetes-validation.yml` | §3.6 |
| Stacks | .NET/NuGet, Go Modules, PHP/Composer, Ruby/Bundler, Yarn, Bun, Gradle, Poetry | §08.1 |
| Monorepo | Ejecución selectiva por cambios | §08.1 |
| Despliegue | Azure, GCP, On-Premise; Kubernetes, Lambda, Functions, VM; Blue/Green, Canary, Recreate | §08.3 |
| Observabilidad | New Relic, Datadog, API propia; `performance.yml` | §07, §3.3 |
| Calidad | `complexity.yml`, `dependency-health.yml`, `architecture-validation.yml` | §3.5 |

---

## 11. Criterios de aceptación del MVP (§13): verificación

| # | Criterio | Fase | Cómo se verifica |
|---|----------|------|------------------|
| 1 | El consumidor invoca workflows centrales sin copiar su implementación | 1 | `node-api` solo contiene hijos de §6. `workflow-validation` lo comprueba desde la Fase 7. |
| 2 | Cada responsabilidad se habilita de forma independiente | 2 | Prueba de activación y desactivación por capacidad. |
| 3 | Los perfiles fijan defaults y se pueden personalizar dentro de las políticas | 2 | Pruebas de precedencia × políticas. |
| 4 | `config.yml` se valida contra un schema versionado y da errores accionables | 1 | Fixtures inválidos con el mensaje esperado. |
| 5 | CI con Node.js/pnpm y Java/Maven | 1, 3 | Pilotos `node-api` y `java-api`. |
| 6 | Unit, integration, E2E, lint, build y coverage con flags y resultados independientes | 1 | Un job por control, cada uno con su check. |
| 7 | Security con SCA y secretos; SAST en el catálogo | 4 | Fixtures de detección + `sast.yml` publicado. |
| 8 | CD consume el artefacto ya construido y validado | 5 | Verificación de digest. |
| 9 | Los eventos de despliegue usan un contrato neutral | 5 (emisión), 6 (colector) | Schema `deployment.v1` + prueba de contrato. |
| 10 | Workflows y acciones con versiones controladas y documentadas | 1 → 7 | Tags SemVer + changelog. `v1.0.0` en la Fase 7. |

---

## 12. Matriz de trazabilidad: catálogo §3 → fase

| Dominio | Workflow | Fase |
|---------|----------|------|
| 3.1 CI/CD | ci | 1 |
| | cd, release, rollback, artifact | 5 |
| 3.2 DevSecOps | security, sast, sca, secrets-scan, iac-scan, security-gate | 4 |
| | container-scan, sbom | 5 |
| | license-scan | 7 |
| 3.3 Observabilidad / DORA | health-check | 5 |
| | observability, dora-metrics, deployment-events, incident-events, monitoring-config | 6 |
| | performance | 8 |
| 3.4 Variables / Config | variables-scan, environment-validation, config-validation | 4 (el resolver base, en la 1) |
| | config-drift, permissions-audit | 7 |
| 3.5 Calidad | code-quality, lint, coverage, sonarqube | 4 |
| | complexity, dependency-health, architecture-validation | 8 |
| 3.6 Infra / Ops | container-build, container-publish | 5 |
| | infrastructure, terraform-plan/apply/destroy, infrastructure-drift, kubernetes-validation | 8 |
| 3.7 Gobernanza | repository-governance, branch-protection, workflow-validation, framework-update, compliance, notifications | 7 |

### Composite Actions (§10)

| Acción | Fase |
|--------|------|
| `validate-config`, `setup-project`, `check-coverage` | 1 |
| `execute-scan` | 4 |
| `publish-artifact`, `deploy-artifact`, `publish-dora-event` | 5 |
| `notify` | 7 |

### Riesgos del §14 → mitigación en el plan

| Riesgo | Mitigación |
|--------|------------|
| Acceso al framework privado | D2 (repositorio público), D3 |
| Configuración YAML no resuelta | Resolver de la Fase 1 |
| Permisos encadenados | Convención de permisos (§2 del plan) |
| Triggers duplicados | Plantillas y prueba de la Fase 2 + `concurrency` |
| Datos DORA incompletos | Contratos y persistencia de la Fase 6 |
| Secretos en logs | Convención de secretos + §6.4 en la Fase 4 |
| Acoplamiento a proveedor | Adapters con contrato común |
| Cambios incompatibles | Proceso de release y pruebas de contrato de la Fase 7 |

---

## 13. Dependencias entre fases

```
F0 Decisiones ──► F1 Core ──► F2 Perfiles ──► F3 Multi-stack ──► F4 Quality+Security ──► F5 CD+Artifacts ──► F6 DORA+Obs ──► F7 Governance ──► F8 Ampliación
                                   ▲ MVP §15 "Primero"                ▲ "Segundo"            ▲ "Tercero"         ▲ "Cuarto"                         ▲ "Quinto"
```

- D6 (persistencia DORA), resuelta el 2026-12-15, era requisito de la Fase 6.
- D8 (cloud y destino) debe estar resuelta antes de empezar la Fase 5.
- D9 (licencias) debe estar resuelta antes de empezar la Fase 4.
