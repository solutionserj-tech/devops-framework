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
| `run` | Comando que ejecuta un control al añadirle su nombre: `pnpm run`, `npm run` o el script de controles de Python. |

## Combinaciones disponibles

| Runtime | Gestor | Versión del runtime | Versión del gestor |
|---|---|---|---|
| `node` | `pnpm` | `runtime.version` > `.nvmrc` > `.node-version` > `22` | `packageManager.version` > campo `packageManager` de `package.json` > `10` |
| `node` | `npm` | Igual que con `pnpm` | `packageManager.version` > campo `packageManager` de `package.json` > la incluida en Node.js |

| `python` | `pip` | `runtime.version` > `.python-version` > `3.13` | `packageManager.version` > la incluida en Python |
| `python` | `uv` | `runtime.version` > `.python-version` > `requires-python` | `packageManager.version` > `required-version` de uv > la última |

Cualquier otra combinación falla e indica cuáles están disponibles.

## Qué necesita el proyecto

| Gestor | Archivos | Instalación |
|---|---|---|
| `pnpm` | `package.json` y `pnpm-lock.yaml` | `pnpm install --frozen-lockfile` |
| `npm` | `package.json` y `package-lock.json` | `npm ci` |
| `pip` | `requirements.txt`, `requirements-dev.txt` o ambos | `pip install` de los que existan |
| `uv` | `pyproject.toml` y `uv.lock` | `uv sync --locked`, que incluye el grupo `dev` |

### Controles en Python

Python no tiene scripts de proyecto, así que cada control ejecuta un comando fijo ([ADR 0012](../../../docs/adr/0012-controles-python.md)). `ruff`, `pytest` y `pytest-cov` deben estar entre las dependencias del proyecto.

| Control | Comando |
|---|---|
| `lint` | `ruff check .` |
| `build` | `pip wheel` o `uv build`; deja el paquete en `dist/` |
| `test:unit` · `test:integration` · `test:e2e` | `pytest tests/unit` · `tests/integration` · `tests/e2e` |
| `coverage` | `pytest tests/unit` con `pytest-cov`; genera `coverage/coverage.json` |

Indica en `pyproject.toml` qué código se mide. Si no, la cobertura incluye también las propias pruebas:

```toml
[tool.coverage.run]
source = ["mi_paquete"]
```

Si el servicio no se empaqueta, desactiva el build con `ci: { build: { enabled: false } }`.

## Añadir un runtime o gestor

1. Acepta la combinación en el paso `plan` y calcula ahí sus versiones.
2. Añade sus pasos de instalación con un `if:`, con la acción oficial fijada por SHA (`setup-java`, `setup-python`…).
3. Cubre la combinación en `self-test.yml` con un proyecto fixture.
