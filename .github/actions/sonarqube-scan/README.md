# sonarqube-scan

Analiza una unidad con SonarQube Cloud o SonarQube Server y espera su quality gate ([ADR 0017](../../../docs/adr/0017-sonarqube-cloud-y-server.md)). La usa [`sonarqube.yml`](../../../docs/contracts/sonarqube.md).

1. **Plan** (`scripts/dist/sonarqube.cjs`). Decide si se analiza: Community Build solo analiza la rama principal. También decide el servidor y las propiedades del análisis, incluida la cobertura que dejó el control `coverage`. Nunca recibe el token.
2. **Token.** Sin token, falla con un mensaje que explica cómo pasarlo.
3. **Análisis** con [`SonarSource/sonarqube-scan-action`](https://github.com/SonarSource/sonarqube-scan-action), fijada por SHA. Espera el quality gate (`sonar.qualitygate.wait=true`) y falla si no se cumple.
4. **SAST**, solo con `sarif` (`scripts/dist/sonarqube-sast.cjs`, [ADR 0018](../../../docs/adr/0018-sast-con-sonarqube.md)). Lee las vulnerabilidades abiertas del análisis que acaba de terminar y las deja en el SARIF común de [`security-gate`](../security-gate/README.md). Se ejecuta aunque el quality gate falle. Si no hubo análisis, como con Community Build en un PR, deja un SARIF sin resultados. Si el análisis no llegó al servidor, no deja SARIF y falla.

```yaml
- uses: solutionserj-tech/devops-framework/.github/actions/sonarqube-scan@v1
  with:
    config: ${{ needs.resolve.outputs.config }}
    working-directory: ${{ matrix.unit.path }}
    unit-name: ${{ matrix.unit.name }}
    token: ${{ secrets.SONAR_TOKEN }}
    host-url: ${{ vars.SONAR_HOST_URL }}
```

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `config` | — | Configuración resuelta (output `config` de `validate-config`). |
| `working-directory` | `.` | Unidad que se analiza. |
| `unit-name` | `""` | Nombre de la unidad. En un monorepo forma parte de la clave del proyecto. |
| `token` | `""` | Token de análisis (secreto `SONAR_TOKEN`). |
| `host-url` | `""` | URL del servidor (variable `SONAR_HOST_URL`). Con `cloud`, vacía = `https://sonarcloud.io`. |
| `event-name`, `ref`, `default-branch` | Los del workflow | Evento, ref y rama principal. El self-test los fija para probar los dos casos de Community Build. |
| `sarif` | `""` | Ruta del SARIF de vulnerabilidades (SAST). Vacía = no se genera. |

## Outputs

| Output | Contenido |
|---|---|
| `skip` | Motivo por el que no se analizó; vacío si se analizó. |
| `project-key` | Clave del proyecto analizado. |
| `findings` | Vulnerabilidades en el SARIF; vacío sin `sarif`. |

## Vulnerabilidades y severidad

Cuentan las incidencias abiertas con impacto en seguridad (`SECURITY`) de la rama o el PR analizado. Su severidad pasa al SARIF así: `BLOCKER` → `critical`, `HIGH` → `high`, `MEDIUM` → `medium`, y `LOW` e `INFO` → `low`. En un servidor anterior a la taxonomía de impactos se usa la severidad de las vulnerabilidades: `BLOCKER` → `critical`, `CRITICAL` → `high`, `MAJOR` → `medium` y el resto → `low`.

Los *security hotspots* no entran: son código que alguien debe revisar en SonarQube, y los controla su quality gate.

El token debe poder ver el proyecto. Un token de análisis de SonarQube Server basta.
