# Publicar una versión

El framework sigue SemVer. Los tags apuntan a un commit **fuera de `main`**, con las referencias internas fijadas a su propia versión ([ADR 0003](adr/0003-lectura-configs-adapters.md) §2). `main` mantiene siempre `@main`. El proceso es manual hasta que se automatice en la Fase 7.

## 1. Preparar

En un PR a `main`, pasa los cambios de `[Unreleased]` a la nueva versión en `CHANGELOG.md`. Mergea y espera a que `framework-checks` y `self-test` terminen en verde en `main`.

## 2. Crear el commit y el tag

En Git Bash, desde un árbol de trabajo limpio:

```bash
VERSION=v0.1.0
git fetch origin
git switch --detach origin/main
npm ci
npm run pin-refs -- "$VERSION"
FRAMEWORK_REF="$VERSION" npm test      # comprueba que todas las referencias usan el tag
git commit -am "release: $VERSION"
git tag -a "$VERSION" -m "$VERSION"
git show --stat "$VERSION"             # solo deben cambiar workflows y acciones
```

## 3. Publicar y comprobar

```bash
git push origin "$VERSION"
git switch main
```

Actualiza un piloto a la nueva versión y comprueba que su CI termina en verde.

## Reglas

- **Un tag `vX.Y.Z` publicado no se mueve ni se borra.** Si hay un error, se publica otra versión.
- El tag mayor móvil `v1` empieza en `v1.0.0` (Fase 7) y solo se mueve después de comprobar la versión en un piloto.
- Mientras el framework esté en `0.x`, una versión menor puede incluir cambios incompatibles. Los consumidores fijan la versión exacta.
