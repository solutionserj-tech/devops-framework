# `execute-scan`

Ejecuta un escáner de [`adapters/security/`](../../../adapters/README.md) y deja un único SARIF normalizado, con un resumen en el job y anotaciones en los archivos.

**No falla si hay hallazgos:** los cuenta en `findings`, y decide quien la llama. Falla si el escáner no pudo completar el análisis.

- **Fase:** 4 · Quality + Security
- **Origen:** §08, §10 · [ADR 0014](../../../docs/adr/0014-adapters-seguridad.md)

## Uso

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0 # Gitleaks analiza también el historial
- id: scan
  uses: solutionserj-tech/devops-framework/.github/actions/execute-scan@v1
  with:
    scanner: gitleaks
    control: secrets
- if: steps.scan.outputs.findings != '0'
  run: exit 1
```

Normalmente no hace falta usarla: la ejecutan [`secrets-scan.yml`](../../../docs/contracts/secrets-scan.md), [`sca.yml`](../../../docs/contracts/sca.md) e [`iac-scan.yml`](../../../docs/contracts/iac-scan.md).

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `scanner` | — (obligatorio) | Adapter que se ejecuta: `gitleaks` o `trivy`. |
| `control` | — (obligatorio) | Qué se analiza: `secrets` con `gitleaks`; `sca` (dependencias) o `iac` (infraestructura) con `trivy`. |
| `path` | `.` | Carpeta que se analiza. Con `gitleaks`, debe ser la raíz de un repositorio Git. |

## Outputs

| Output | Contenido |
|---|---|
| `sarif` | Ruta absoluta del SARIF normalizado, `<control>.sarif`. Cada ejecución usa su propia carpeta. Las rutas de los hallazgos parten de la raíz del repositorio. `properties.severity` es `critical`, `high`, `medium`, `low` o `unknown`; los secretos no la llevan. |
| `findings` | Número de hallazgos, sin repetidos. |

## Requisitos

Runner Linux x64 con Node.js en el PATH, como `ubuntu-latest`.
