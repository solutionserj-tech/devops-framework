# Contrato · `security.yml`

Workflow reutilizable que ejecuta los controles de seguridad y decide si bloquean (§3.2, §6.2). Fase 4 · SDF-48.

```yaml
permissions:
  contents: read

jobs:
  security:
    uses: solutionserj-tech/devops-framework/.github/workflows/security.yml@v1
    with:
      iac-scan-enabled: true
```

Es la forma recomendada de usar los controles: no hace falta llamar a cada uno. Si lo haces, usa un workflow hijo distinto, porque sus artifacts tienen el mismo nombre.

## Inputs

Todos son opcionales. Un input vacío significa **no informado**: vale lo que diga `security` en `.devops/config.yml`. Un input informado gana a la configuración, salvo frente a una política obligatoria ([ADR 0005](../adr/0005-politicas-obligatorias.md)).

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `working-directory` | string | `.` | Raíz del proyecto dentro del repositorio. Solo se usa para leer la configuración: los controles analizan el repositorio completo. |
| `sast-enabled` | string | `""` | Sobrescribe `security.sast`. **Aún no disponible** (SDF-49). |
| `sca-enabled` | string | `""` | Sobrescribe `security.sca`. Obligatorio: `false` hace fallar el workflow. |
| `secrets-enabled` | string | `""` | Sobrescribe `security.secrets`. Obligatorio: `false` hace fallar el workflow. |
| `container-scan-enabled` | string | `""` | Sobrescribe `security.container`. **Aún no disponible** (Fase 5). |
| `iac-scan-enabled` | string | `""` | Sobrescribe `security.iac`. |

Los `*-enabled` admiten `true` o `false`, con o sin comillas. Activar un control que aún no está disponible deja un aviso y no falla.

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

El ejemplo de §6.2 concede además `security-events: write`, que hoy no se usa ([ADR 0009](../adr/0009-licencias-sast.md)).

## Jobs

| Job | Se ejecuta si | Workflow |
|---|---|---|
| `resolve` | Siempre. Falla si la configuración no es válida o desactiva un control obligatorio. | — |
| `secrets` | Siempre | [`secrets-scan.yml`](secrets-scan.md) |
| `sca` | Siempre | [`sca.yml`](sca.md) |
| `iac` | `security.iac` | [`iac-scan.yml`](iac-scan.md) |
| `gate` | Siempre, salvo que se cancele la ejecución | [`security-gate.yml`](security-gate.md) |

Qué severidades bloquean está en el [contrato del gate](security-gate.md#qué-bloquea). Para exigirlo en los PRs, marca como obligatorios los checks `resolve`, `secrets` y `gate`.

## Artifacts

Los de cada control: `sarif-secrets`, `sarif-sca` y `sarif-iac`.

## Concurrencia

Grupo `devops-security-<workflow hijo>-<ref>`. En pull requests, un push nuevo cancela la ejecución anterior; en pushes a ramas y en ejecuciones programadas no se cancela.
