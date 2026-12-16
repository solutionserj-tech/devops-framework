# `setup-project`

Prepara un proyecto para ejecutar sus controles: instala el runtime, el gestor de paquetes y las dependencias, con caché.

- **Fase:** 1 · Core
- **Origen:** §08.1 · [ADR 0011](../../../docs/adr/0011-adapters-en-yaml.md)

## Uso

```yaml
- uses: actions/checkout@<sha>
- id: project
  uses: solutionserj-tech/devops-framework/.github/actions/setup-project@v1
  with:
    config: ${{ needs.resolve.outputs.config }}
- run: ${{ steps.project.outputs.run }} lint
```

## Inputs

| Input | Por defecto | Descripción |
|---|---|---|
| `config` | — (obligatorio) | Output `config` de `validate-config`. |
| `working-directory` | `.` | Unidad a procesar (la `path` de la matrix). |

## Outputs

| Output | Contenido |
|---|---|
| `run` | Comando que ejecuta un script del proyecto, p. ej. `pnpm run` o `npm run`. |

## Combinaciones disponibles

| Runtime | Gestor | Versión del runtime | Versión del gestor |
|---|---|---|---|
| `node` | `pnpm` | `runtime.version` > `.nvmrc` > `.node-version` > `22` | `packageManager.version` > campo `packageManager` de `package.json` > `10` |
| `node` | `npm` | Igual que con `pnpm` | `packageManager.version` > campo `packageManager` de `package.json` > la incluida en Node.js |

Cualquier otra combinación falla e indica cuáles están disponibles. El proyecto necesita `package.json` y el lockfile de su gestor (`pnpm-lock.yaml` o `package-lock.json`).

## Añadir un runtime o gestor

1. Acepta la combinación en el paso `plan` y calcula ahí sus versiones.
2. Añade sus pasos de instalación con un `if:`, con la acción oficial fijada por SHA (`setup-java`, `setup-python`…).
3. Cubre la combinación en `self-test.yml` con un proyecto fixture.
