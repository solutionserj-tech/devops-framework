# Contrato · `config-validation.yml`

Workflow reutilizable que valida y resuelve `.devops/config.yml` sin ejecutar nada más (§3.4, §6.4). Fase 4 · SDF-57.

```yaml
permissions:
  contents: read

jobs:
  config:
    uses: solutionserj-tech/devops-framework/.github/workflows/config-validation.yml@v1
```

Es el mismo resolver que usan `ci.yml` y `security.yml` en su job `resolve`. Sirve para comprobar un cambio de configuración por separado o para dar la configuración resuelta a otros jobs. Valida el archivo contra el schema (`configs/schemas/config.v1.schema.json`) y las políticas obligatorias, y falla con errores que indican archivo, línea y cómo corregirlo.

## Inputs

| Input | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `config-file` | string | `.devops/config.yml` | Ruta de la configuración, relativa a la raíz del repositorio. |
| `working-directory` | string | `.` | Raíz del proyecto dentro del repositorio. |

## Outputs

| Output | Contenido |
|---|---|
| `config` | Configuración resuelta y normalizada (JSON en una línea). |
| `matrix` | Unidades a construir: `[{"name", "path"}]` (JSON). |

## Secrets

Ninguno.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Jobs

| Job | Se ejecuta si | Workflow |
|---|---|---|
| `validate` | Siempre. Falla si la configuración no es válida. | — |
