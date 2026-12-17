# `security-gate`

Aplica la política de [`configs/policies/security.yml`](../../../configs/policies/security.yml) a los SARIF que deja [`execute-scan`](../execute-scan/README.md), y resume el resultado por control.

Falla si algún hallazgo bloquea o si falta el resultado de un control exigido.

- **Fase:** 4 · Quality + Security
- **Origen:** §3.2 · [ADR 0015](../../../docs/adr/0015-security-gate.md)

## Uso

Normalmente no hace falta usarla: la ejecuta [`security-gate.yml`](../../../docs/contracts/security-gate.md), que antes descarga los SARIF.

```yaml
- uses: solutionserj-tech/devops-framework/.github/actions/security-gate@v1
  with:
    path: ${{ runner.temp }}/sarif
    controls: iac
```

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `path` | — (obligatorio) | Carpeta con los SARIF, uno por control: `<control>.sarif`. |
| `controls` | `""` | Controles que debían ejecutarse, separados por espacios. Los obligatorios se exigen siempre. |

## Outputs

| Output | Contenido |
|---|---|
| `blocking` | Número de hallazgos que bloquean. También se escribe si el gate falla. |

## Requisitos

Runner con Node.js y `yq` (mikefarah) en el PATH, como `ubuntu-latest`.
