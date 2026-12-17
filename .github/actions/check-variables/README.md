# `check-variables`

Compara las variables y secretos que el repositorio declara en `.devops/config.yml` y usa en sus workflows con los que existen. Solo recibe nombres y su presencia (`true` o `false`), nunca valores. La usan [`variables-scan.yml`](../../../docs/contracts/variables-scan.md) y [`environment-validation.yml`](../../../docs/contracts/environment-validation.md).

- **Fase:** 4 · Quality + Security
- **Jira:** SDF-57
- **Origen:** §3.4, §6.4 · [ADR 0016](../../../docs/adr/0016-variables-sin-valores.md)

## Uso

Una Composite Action no tiene acceso a los contextos `vars` y `secrets`, así que la presencia la calcula el workflow entre los dos pasos:

```yaml
- id: plan
  uses: solutionserj-tech/devops-framework/.github/actions/check-variables@v1
  with:
    mode: plan
    config: ${{ steps.config.outputs.config }}

- id: present      # vars[nombre] != '' por cada nombre de plan; al runner solo llega true o false
  ...

- uses: solutionserj-tech/devops-framework/.github/actions/check-variables@v1
  with:
    mode: check
    config: ${{ steps.config.outputs.config }}
    vars: ${{ steps.plan.outputs.vars }}
    vars-present: ${{ steps.present.outputs.vars }}
```

El paso `present` completo está en `variables-scan.yml`.

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `mode` | — | `plan`: nombres a comprobar. `check`: la comprobación. |
| `config` | — | Configuración resuelta (output `config` de `validate-config`). |
| `config-file` | `.devops/config.yml` | Ruta de la configuración, para los mensajes. |
| `environment` | vacío | Entorno que se valida. Vacío = repositorio y organización. |
| `vars` | `[]` | Output `vars` de `plan`. |
| `vars-present` | vacío | Presencia de cada nombre de `vars`. |
| `secrets` | `[]` | Output `secrets` de `plan`. |
| `secrets-present` | vacío | Presencia de cada nombre de `secrets`. Vacío = no se comprueban. |

## Outputs

| Output | Contenido |
|---|---|
| `vars` | `plan`: nombres de las variables a comprobar (JSON), hasta 30. |
| `secrets` | `plan`: nombres de los secretos a comprobar (JSON), hasta 30. |
| `missing` | `check`: cuántas variables o secretos faltan. |
