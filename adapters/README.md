# Adapters

Un adapter conecta el framework con una tecnología concreta: un runtime, un gestor de paquetes y, en fases posteriores, herramientas de seguridad, plataformas de despliegue, clouds y proveedores de observabilidad (§08.1). Las Composite Actions no conocen ninguna tecnología: leen el manifiesto `adapter.yml` del adapter que pide la configuración resuelta.

```
adapters/
├── runtimes/<nombre>/adapter.yml           # Fase 1: node
├── package-managers/<nombre>/adapter.yml   # Fase 1: pnpm
├── security/ · deployments/ · cloud-providers/ · observability/   # fases 3, 5 y 6
```

El nombre de la carpeta es el valor de la configuración (`runtime.language: node` → `runtimes/node`). Si la configuración pide un adapter que no existe, las acciones fallan con la lista de los disponibles.

## Runtime

```yaml
schema: 1
name: node                 # igual que la carpeta
kind: runtime
setup: setup-node          # paso condicional de setup-runtime que lo instala
default-version: "22"
version-files: [.nvmrc, .node-version]
coverage:                  # opcional: cómo leer el reporte para aplicar el umbral
  format: istanbul-json-summary
  report: coverage/coverage-summary.json
  metric: lines            # lines | statements | functions | branches
  hint: Cómo generar el reporte (se muestra si falta).
```

**Versión:** `runtime.version` de la config > primer `version-files` encontrado en la unidad > `default-version`.

Como `uses:` no admite expresiones, `setup` nombra un paso que tiene que existir en `.github/actions/setup-runtime/action.yml`, con un `if: steps.plan.outputs.setup == '<valor>'` y la acción fijada por SHA. Añadir un runtime nuevo implica el manifiesto y ese paso.

## Gestor de paquetes

```yaml
schema: 1
name: pnpm
kind: package-manager
runtime: node                          # runtime con el que es compatible
default-version: "10"
manifest-file: package.json            # su campo "packageManager" fija la versión si la config no lo hace
lockfile: pnpm-lock.yaml               # install-dependencies exige que exista
setup: npm install --global pnpm@{version}
install: pnpm install --frozen-lockfile
run-script: pnpm run {script}
cache:                                 # opcional
  path-command: pnpm store path --silent
  key-files: [pnpm-lock.yaml]
scripts:                               # tarea del framework → script del proyecto (obligatorias todas)
  lint: lint
  test:unit: test:unit
  test:integration: test:integration
  test:e2e: test:e2e
  coverage: coverage
  build: build
```

**Versión:** `packageManager.version` de la config > campo `packageManager` del `manifest-file` > `default-version`.

## Reglas

- **Seguridad:** los comandos son texto del framework, nunca del consumidor. Los únicos valores sustituidos son `{version}`, validada con `^[0-9A-Za-z][0-9A-Za-z.+-]*$`, y `{script}`, que sale del propio manifiesto.
- **Contrato con el proyecto:** el consumidor define en su `package.json` los scripts de `scripts`. Si falta uno de un control activo, el CI falla antes de ejecutar nada e indica que lo añada o que desactive el flag.
- **Pruebas:** `tests/unit/adapters/plan.test.ts` comprueba que todos los manifiestos del repositorio son válidos.
