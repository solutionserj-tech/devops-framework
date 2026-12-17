# Contrato · `sca.yml`

Workflow reutilizable que busca dependencias vulnerables con Trivy (§3.2). Fase 4 · SDF-50.

```yaml
permissions:
  contents: read

jobs:
  sca:
    uses: solutionserj-tech/devops-framework/.github/workflows/sca.yml@v1
```

Es un control obligatorio: no tiene inputs ni lee `.devops/config.yml` ([ADR 0014](../adr/0014-adapters-seguridad.md)).

**No bloquea por los hallazgos:** solo falla si no pudo analizar. Los umbrales por severidad los aplica [`security-gate.yml`](security-gate.md).

## Inputs

Ninguno.

## Outputs

| Output | Contenido |
|---|---|
| `findings` | Número de vulnerabilidades, de cualquier severidad. |

## Secrets

Ninguno.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Artifacts

`sarif-sca`: hallazgos en formato SARIF, durante 30 días.

## Qué analiza

Todo el repositorio, incluidos los paquetes de un monorepo. No cuenta las dependencias de desarrollo de Node.js y uv.

| Stack | Archivo | Ten en cuenta |
|---|---|---|
| npm · pnpm | `package-lock.json` · `pnpm-lock.yaml` | — |
| uv | `uv.lock` | — |
| pip | `requirements.txt` | Solo las dependencias con versión exacta (`==`). Las demás, y las de `pyproject.toml`, no se analizan. |
| Maven | `pom.xml` | Las transitivas se consultan en Maven Central. Si falta alguna, el job avisa; si Maven Central limita las peticiones, falla. |

Si no encuentra ningún archivo, el job termina bien con un aviso.

## Excepciones

Corrige la dependencia siempre que haya versión. Si no puedes, anota la vulnerabilidad en `.trivyignore`, en la raíz, con el motivo y una fecha límite. Al pasar la fecha, vuelve a aparecer:

```
# No usamos la función afectada. Revisar con la próxima versión.
CVE-2021-23337 exp:2027-03-01
```

El `trivy.yaml` del repositorio no tiene efecto.
