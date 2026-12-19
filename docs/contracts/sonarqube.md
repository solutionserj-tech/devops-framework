# Contrato · `sonarqube.yml`

Workflow reutilizable que analiza el código con SonarQube Cloud o SonarQube Server y aplica su quality gate (§3.5). Fase 4 · SDF-56, [ADR 0017](../adr/0017-sonarqube-cloud-y-server.md).

```yaml
permissions:
  contents: read

jobs:
  sonarqube:
    uses: solutionserj-tech/devops-framework/.github/workflows/sonarqube.yml@v1
    with:
      config-file: .devops/config.yml
    secrets:
      SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

Se configura en `.devops/config.yml`:

```yaml
# SonarQube Cloud
sonarqube:
  enabled: true
  edition: cloud
  organization: mi-org            # obligatoria con cloud
  project-key: mi-org_orders-api  # opcional; por defecto, <owner>_<repo>

# SonarQube Server con Community Build
sonarqube:
  enabled: true
  edition: community              # o developer, enterprise, datacenter
```

| Edición | Servidor | Pull requests y otras ramas | Rama principal |
|---|---|---|---|
| `cloud` | `SONAR_HOST_URL` o, si no existe, `https://sonarcloud.io` | Se analizan | Se analiza |
| `community` | `SONAR_HOST_URL`, obligatoria | **No se analizan**: Community Build solo analiza la rama principal | Se analiza |
| `developer`, `enterprise`, `datacenter` | `SONAR_HOST_URL`, obligatoria | Se analizan | Se analiza |

El workflow espera el resultado del quality gate y falla si no se cumple.

## Inputs

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `working-directory` | string | `.` | Raíz del proyecto dentro del repositorio. |
| `runtime` | string | `""` | Sobrescribe `runtime.language`. |
| `runtime-version` | string | `""` | Sobrescribe `runtime.version`. |
| `package-manager` | string | `""` | Sobrescribe `packageManager.name`. |
| `package-manager-version` | string | `""` | Sobrescribe `packageManager.version`. |
| `runs-on` | string | `ubuntu-latest` | Runner del análisis: una etiqueta o una lista JSON, p. ej. `["self-hosted", "sonar"]`. Usa un runner propio si tu servidor no es accesible desde internet. |
| `sarif` | boolean | `false` | Deja las vulnerabilidades en el artifact `sarif-sast` para `security-gate.yml`. Lo usa [`sast.yml`](sast.md). |

## Outputs

Ninguno.

## Secrets

| Secret | Obligatorio | Descripción |
|---|---|---|
| `SONAR_TOKEN` | Si `sonarqube.enabled` | Token de análisis de SonarQube. Pásalo explícitamente, como en el ejemplo: `secrets: inherit` solo funciona dentro de la misma organización. |

La URL del servidor va en la variable `SONAR_HOST_URL` del repositorio o de la organización. El workflow la lee directamente.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Jobs

| Job | Se ejecuta si | Falla el workflow si falla |
|---|---|---|
| `resolve` | Siempre | Sí. Una configuración inválida se reporta con anotaciones en el archivo. |
| `sonarqube` | `sonarqube.enabled` | Sí: sin token, sin servidor o si no se cumple el quality gate |
| `sast` | `sarif` y `sonarqube.enabled`, aunque falle `sonarqube` | Sí, si falta el SARIF de alguna unidad |

El job `sonarqube` se ejecuta una vez por unidad. Antes del análisis ejecuta el control `coverage` para enviar la cobertura, porque el quality gate la necesita.

## Requisitos del proyecto

Los de [`ci.yml`](ci.md#requisitos-del-proyecto), más el informe de cobertura que lee SonarQube:

- **Node.js:** el script `coverage` debe dejar también `coverage/lcov.info` (reporter `lcov` de Istanbul).
- **Python:** el framework genera `coverage/coverage.xml`.
- **Java:** JaCoCo genera `target/site/jacoco/jacoco.xml` en cada módulo.

Si el proyecto tiene `sonar-project.properties`, ese archivo decide fuentes, pruebas y cobertura. El framework solo pasa la clave, la organización y la espera del quality gate.

## Concurrencia

Grupo `devops-sonarqube-<workflow hijo>-<ref>-<config-file>`. En pull requests, un push nuevo cancela la ejecución anterior; en pushes a ramas no se cancela.
