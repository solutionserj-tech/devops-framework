# Contrato · `secrets-scan.yml`

Workflow reutilizable que busca secretos en los archivos y en el historial con Gitleaks (§3.2, §6.4). Fase 4 · SDF-51.

```yaml
permissions:
  contents: read

jobs:
  secrets:
    uses: solutionserj-tech/devops-framework/.github/workflows/secrets-scan.yml@v1
```

Es un control obligatorio: no tiene inputs, no lee `.devops/config.yml` y bloquea con cualquier hallazgo ([ADR 0014](../adr/0014-adapters-seguridad.md)).

## Inputs

Ninguno.

## Outputs

| Output | Contenido |
|---|---|
| `findings` | Número de secretos encontrados. |

## Secrets

Ninguno.

## Permisos

El workflow hijo debe conceder como mínimo:

```yaml
permissions:
  contents: read
```

## Artifacts

`sarif-gitleaks`: hallazgos en formato SARIF, durante 30 días. Indica archivo, línea, regla y commit; nunca el valor.

## Si encuentra un secreto

1. **Revócalo y genera otro.** Borrarlo del código no basta: sigue en el historial y cualquiera con acceso al repositorio pudo leerlo.
2. Quita el valor del código y léelo de un secret de GitHub.
3. Anota el hallazgo ya revocado en `.gitleaksignore`, en la raíz del repositorio. El job summary da los datos de cada línea:

   ```
   # Clave revocada el 2026-12-17
   src/config.ts:github-pat:12
   ```

Un falso positivo se anota igual. El `.gitleaks.toml` del repositorio y los comentarios `gitleaks:allow` no tienen efecto.

Se analiza el historial de la referencia que lanza el workflow, no el de otras ramas. Al adoptar el control pueden aparecer secretos antiguos: hay que tratarlos todos para que pase.

## Requisitos

Runner `ubuntu-latest`, que es el que usa el workflow.
