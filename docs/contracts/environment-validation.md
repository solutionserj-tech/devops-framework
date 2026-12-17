# Contrato · `environment-validation.yml`

Workflow reutilizable que comprueba que existen las variables y secretos que necesita un entorno de GitHub, sin leer sus valores (§3.4, §6.4). Fase 4 · SDF-57, [ADR 0016](../adr/0016-variables-sin-valores.md).

```yaml
permissions:
  contents: read

jobs:
  production:
    uses: solutionserj-tech/devops-framework/.github/workflows/environment-validation.yml@v1
    with:
      environment: production
```

Pensado para ejecutarse antes de desplegar, o a demanda (`workflow_dispatch`). Valida lo que declara `variables.environments.<entorno>` en `.devops/config.yml` y las referencias `vars.X` y `secrets.X` de los jobs de `.github/workflows/` que usan ese entorno. Los controles son los de [`variables-scan.yml`](variables-scan.md#qué-comprueba); las variables y secretos pueden estar en el entorno, en el repositorio o en la organización.

## Inputs

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `environment` | string | — (obligatorio) | Entorno de GitHub. Debe estar en `variables.environments`. |
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `check-secrets` | boolean | `false` | Comprueba también que existan los secretos. Requiere `secrets: inherit`. |

## Outputs

| Output | Contenido |
|---|---|
| `missing` | Variables o secretos que faltan. |

## Secrets

Como en [`variables-scan.yml`](variables-scan.md#secrets): `secrets: inherit` y `check-secrets: true` para comprobar los secretos, solo en la misma organización o empresa que el framework.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Jobs

| Job | Se ejecuta si | Workflow |
|---|---|---|
| `resolve` | Siempre. Falla si la configuración no es válida o si el entorno no está en `variables.environments`. | — |
| `environment` | `resolve` termina bien. Su nombre en GitHub es el del entorno. | — |

## El entorno

- El job `environment` entra en el entorno con `deployment: false`: lee sus variables y secretos sin registrar un despliegue.
- **Los revisores obligatorios y los temporizadores de espera del entorno se siguen aplicando**: en un entorno protegido, la validación espera la aprobación.
- GitHub rechaza `deployment: false` si el entorno tiene reglas de protección personalizadas (*custom deployment protection rules*).
- `resolve` comprueba antes que el entorno esté declarado, porque GitHub crea un entorno que no existe al usarlo en un job: un nombre mal escrito dejaría uno nuevo.
