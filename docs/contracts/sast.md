# Contrato · `sast.yml`

Workflow reutilizable de análisis estático de seguridad (§3.2). Fase 4 · SDF-49, [ADR 0018](../adr/0018-sast-con-sonarqube.md).

Ejecuta el análisis de [`sonarqube.yml`](sonarqube.md) y deja sus vulnerabilidades en el artifact `sarif-sast`, que lee [`security-gate.yml`](security-gate.md). Lo llama `security.yml` cuando `security.sast` y `sonarqube.enabled` están activos. No hace falta llamarlo desde un repositorio.

```yaml
jobs:
  sast:
    uses: solutionserj-tech/devops-framework/.github/workflows/sast.yml@v1
    with:
      config-file: .devops/config.yml
    secrets:
      SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

La configuración de SonarQube, el servidor y el token son los de [`sonarqube.yml`](sonarqube.md).

## Qué bloquea

Las vulnerabilidades abiertas (incidencias con impacto `SECURITY`) de la rama o el PR analizado, con la política de [`security-gate`](security-gate.md): bloquean `critical` y `high`.

| SonarQube | SARIF |
|---|---|
| `BLOCKER` | `critical` |
| `HIGH` | `high` |
| `MEDIUM` | `medium` |
| `LOW`, `INFO` | `low` |

Los *security hotspots* no entran: se revisan en SonarQube y los controla su quality gate.

Con Community Build, un PR no se analiza: el SARIF queda vacío y el gate no bloquea. La vulnerabilidad aparece en el análisis de la rama principal.

## Inputs

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `working-directory` | string | `.` | Raíz del proyecto dentro del repositorio. |
| `runs-on` | string | `ubuntu-latest` | Runner del análisis: una etiqueta o una lista JSON. Usa un runner propio si tu servidor no es accesible desde internet. |

## Outputs

Ninguno. El resultado es el artifact `sarif-sast`.

## Secrets

| Secret | Obligatorio | Descripción |
|---|---|---|
| `SONAR_TOKEN` | Si `sonarqube.enabled` | Token de SonarQube. Debe poder leer el proyecto; en SonarQube Server, un token de análisis basta. Pásalo explícitamente. |

## Permisos

```yaml
permissions:
  contents: read
```

## Jobs

| Job | Se ejecuta si | Falla el workflow si falla |
|---|---|---|
| `sonarqube` | Siempre: llama a `sonarqube.yml` con `sarif: true` | Sí: los mismos casos que `sonarqube.yml`, o si no se pudieron leer las vulnerabilidades |

## Requisitos

Los de [`sonarqube.yml`](sonarqube.md#requisitos-del-proyecto), y SonarQube Server 10.2 o posterior, o SonarQube Cloud.
