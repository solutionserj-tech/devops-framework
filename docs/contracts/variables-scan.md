# Contrato · `variables-scan.yml`

Workflow reutilizable que comprueba las variables y secretos de GitHub que usa el repositorio, sin leer sus valores (§3.4, §6.4). Fase 4 · SDF-57, [ADR 0016](../adr/0016-variables-sin-valores.md).

```yaml
permissions:
  contents: read

jobs:
  variables-scan:
    uses: solutionserj-tech/devops-framework/.github/workflows/variables-scan.yml@v1
```

Solo se ejecuta si `workflows.variables-scan` está activo en `.devops/config.yml`. Si no, deja un aviso y no comprueba nada.

## Qué comprueba

Revisa lo que declara `variables` en `.devops/config.yml` y las referencias `vars.X` y `secrets.X` de `.github/workflows/`, en las expresiones `${{ }}` y en las condiciones `if`.

No cuenta los workflows que solo se disparan con `workflow_call` y que ningún workflow del repositorio llama con `./.github/workflows/…`: son para otros repositorios, y sus `vars` y `secrets` son de quien los llama.

| Control | Resultado |
|---|---|
| **Convención.** Los nombres van en MAYÚSCULAS, con dígitos y guiones bajos, sin el prefijo `GITHUB_`. | Error |
| **Presencia de variables.** Cada variable declarada en `variables.vars` existe en el repositorio o en la organización y no está vacía. | Error |
| **Referencias inexistentes.** Cada `vars.X` usado en un job sin entorno existe. Si no existiera, GitHub la evaluaría como texto vacío sin avisar. | Error |
| **Presencia de secretos.** Igual que las variables, con `variables.secrets` y `secrets.X`. Solo con `check-secrets: true`. | Error |
| **Secretos sin declarar.** Sin `check-secrets`, un `secrets.X` que no está en `variables.secrets` no se puede comprobar. | Aviso |
| **Entornos.** Un job con un entorno que no está en `variables.environments`, o que lo elige al ejecutarse. | Aviso |

Las referencias de los jobs con `environment` se validan con [`environment-validation.yml`](environment-validation.md).

```yaml
# .devops/config.yml
workflows:
  variables-scan: true
variables:
  vars: [AWS_REGION]
  secrets: [NPM_TOKEN]
  environments:
    production:
      vars: [API_URL]
      secrets: [DEPLOY_ROLE_ARN]
```

## Inputs

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `check-secrets` | boolean | `false` | Comprueba también que existan los secretos. Requiere `secrets: inherit`. |

## Outputs

| Output | Contenido |
|---|---|
| `missing` | Variables o secretos que faltan. |

## Secrets

Ninguno obligatorio. Para comprobar los secretos, el workflow hijo pasa `secrets: inherit` y `check-secrets: true`:

```yaml
jobs:
  variables-scan:
    uses: solutionserj-tech/devops-framework/.github/workflows/variables-scan.yml@v1
    secrets: inherit
    with:
      check-secrets: true
```

GitHub solo permite `secrets: inherit` si el repositorio es de la misma organización o empresa que el framework. Ni así llega un valor al runner: la expresión devuelve `true` o `false` ([ADR 0016](../adr/0016-variables-sin-valores.md)).

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Jobs

| Job | Se ejecuta si | Workflow |
|---|---|---|
| `variables` | Siempre. Falla si la configuración no es válida o si un control da error. | — |

## Límites

- Comprueba hasta 30 variables y 30 secretos. Del resto avisa sin comprobarlos.
- Las variables de la organización cuentan solo si el repositorio tiene acceso a ellas.
- No revisa los scripts que leen variables de entorno, solo las expresiones de los workflows.
