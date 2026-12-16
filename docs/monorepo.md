# Monorepos

`ci.yml` ejecuta cada control una vez por paquete, cada uno con su propio check: `lint (packages/api)`, `lint (packages/web)`…

```yaml
project:
  name: mi-monorepo
  type: backend
  structure: monorepo
```

## Qué paquetes se ejecutan

Se usa la primera lista que exista:

1. `project.packages` en `.devops/config.yml`.
2. `packages` en `pnpm-workspace.yaml`.
3. `workspaces` en `package.json`.

```yaml
project:
  structure: monorepo
  packages:
    - services/*
    - "!services/legacy"
```

- Las rutas y los patrones son relativos a la raíz del proyecto. `**` busca a cualquier profundidad y `!` excluye.
- Cuenta como paquete una carpeta con `package.json`, `pyproject.toml`, `requirements.txt`, `requirements-dev.txt` o `pom.xml`. La raíz solo se incluye si se declara `.`.
- Con uv hay que declarar `project.packages`: su workspace no se detecta.
- Si no hay ningún paquete, o uno de los patrones declarados no encuentra nada, la configuración falla.

## Requisitos

- **Todos los paquetes usan la misma configuración:** runtime, gestor, controles activos y umbral de coverage.
- **Cada paquete define todos los controles activos.** Si uno no tiene `test:unit`, por ejemplo, ese control falla. Deja fuera con `project.packages` los paquetes que no tienen código que probar.
- **El lockfile** puede estar en la raíz del workspace o en cada paquete.
- **Cada job parte de un checkout limpio.** Si un paquete necesita compilada otra parte del workspace, hazlo en sus scripts. Con pnpm:

  ```json
  "pretest:unit": "pnpm --filter \"{.}^...\" run build"
  ```

## Maven

Un proyecto multimódulo funciona con `structure: single`: los controles se ejecutan desde el `pom.xml` raíz sobre todos los módulos. Usa `monorepo` solo si son proyectos Maven independientes.

## Limitaciones

- Se ejecutan todos los paquetes aunque solo cambie uno. La ejecución selectiva está prevista para la Fase 8.
- GitHub Actions admite 256 paquetes como máximo.
