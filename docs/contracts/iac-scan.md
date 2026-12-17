# Contrato · `iac-scan.yml`

Workflow reutilizable que busca configuración insegura de infraestructura con Trivy (§3.2). Fase 4 · SDF-52.

```yaml
permissions:
  contents: read

jobs:
  iac:
    uses: solutionserj-tech/devops-framework/.github/workflows/iac-scan.yml@v1
```

Normalmente no hace falta llamarlo: [`security.yml`](security.md) lo ejecuta si `security.iac` está activo.

No lee `.devops/config.yml`: se ejecuta siempre que se llama ([ADR 0014](../adr/0014-adapters-seguridad.md)).

**No bloquea por los hallazgos:** solo falla si no pudo analizar. Los umbrales por severidad los aplica [`security-gate.yml`](security-gate.md).

## Inputs

Ninguno.

## Outputs

| Output | Contenido |
|---|---|
| `findings` | Número de problemas, de cualquier severidad. |

## Secrets

Ninguno.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Artifacts

`sarif-iac`: hallazgos en formato SARIF, durante 30 días.

## Qué analiza

Terraform (`.tf`), OpenTofu (`.tofu`), manifiestos de Kubernetes, charts de Helm, CloudFormation y Dockerfiles de todo el repositorio. Si no encuentra ninguno, el job termina bien con un aviso.

## Excepciones

Anota la regla en `.trivyignore`, en la raíz, con el motivo. Se aplica a todo el repositorio:

```
# El balanceador es público a propósito.
AWS-0107
```

En Terraform puedes limitarla a un recurso con un comentario `#trivy:ignore:AWS-0107` encima. El `trivy.yaml` del repositorio no tiene efecto.
