# sonarqube-scan

Analiza una unidad con SonarQube Cloud o SonarQube Server y espera su quality gate ([ADR 0017](../../../docs/adr/0017-sonarqube-cloud-y-server.md)). La usa [`sonarqube.yml`](../../../docs/contracts/sonarqube.md).

1. **Plan** (`scripts/dist/sonarqube.cjs`). Decide si se analiza: Community Build solo analiza la rama principal. También decide el servidor y las propiedades del análisis, incluida la cobertura que dejó el control `coverage`. Nunca recibe el token.
2. **Token.** Sin token, falla con un mensaje que explica cómo pasarlo.
3. **Análisis** con [`SonarSource/sonarqube-scan-action`](https://github.com/SonarSource/sonarqube-scan-action), fijada por SHA. Espera el quality gate (`sonar.qualitygate.wait=true`) y falla si no se cumple.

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

## Outputs

| Output | Contenido |
|---|---|
| `skip` | Motivo por el que no se analizó; vacío si se analizó. |
| `project-key` | Clave del proyecto analizado. |
