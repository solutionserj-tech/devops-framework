# Contrato · `security-gate.yml`

Workflow reutilizable que decide si los hallazgos de seguridad bloquean (§3.2). Reúne los resultados de los demás controles de la misma ejecución y les aplica la política de la organización. Fase 4 · SDF-53.

Normalmente no hace falta llamarlo: lo ejecuta [`security.yml`](security.md). Por separado, se usa así:

```yaml
permissions:
  contents: read

jobs:
  secrets:
    uses: solutionserj-tech/devops-framework/.github/workflows/secrets-scan.yml@v1
  sca:
    uses: solutionserj-tech/devops-framework/.github/workflows/sca.yml@v1
  iac:
    uses: solutionserj-tech/devops-framework/.github/workflows/iac-scan.yml@v1
  gate:
    needs: [secrets, sca, iac]
    if: ${{ !cancelled() }}
    uses: solutionserj-tech/devops-framework/.github/workflows/security-gate.yml@v1
    with:
      controls: iac
```

El `if` es necesario: sin él, si un control falla, GitHub omite el gate y un check omitido cuenta como superado.

## Qué bloquea

| Caso | Resultado |
|---|---|
| Hallazgo `critical` o `high` | Bloquea |
| Hallazgo sin severidad, como un secreto | Bloquea |
| Falta el resultado de un control exigido: no se ejecutó o no pudo analizar | Bloquea |
| Hallazgo `medium`, `low` o `unknown` (la herramienta no conoce su severidad) | Informa |

Siempre se exigen `sca` y `secrets`, aunque no se indiquen en `controls`. Las severidades y los controles obligatorios están en [`configs/policies/security.yml`](../../configs/policies/security.yml). Un repositorio no puede cambiarlos ([ADR 0015](../adr/0015-security-gate.md)).

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `controls` | `""` | Controles que también debían ejecutarse, separados por espacios. Hoy: `iac`. |

## Outputs

| Output | Contenido |
|---|---|
| `blocking` | Número de hallazgos que bloquean. |

## Secrets

Ninguno.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Artifacts

No genera ninguno. Lee los `sarif-*` de la misma ejecución.

## Excepciones

Se anotan en el control que encontró el problema, no en el gate: `.trivyignore` para [dependencias](sca.md#excepciones) e [infraestructura](iac-scan.md#excepciones), y `.gitleaksignore` para [secretos](secrets-scan.md#si-encuentra-un-secreto).
