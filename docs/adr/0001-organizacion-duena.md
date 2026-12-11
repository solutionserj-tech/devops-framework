# ADR 0001 · Organización dueña del repositorio

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §01
- **Jira:** SDF-10

## Contexto

El documento usa `KUSKIQTECH/devops-framework` en todos los ejemplos. El repositorio real vive en `https://github.com/solutionserj-tech/devops-framework`. El `ORG` queda incrustado en cada `uses:` de los consumidores, así que cambiarlo después de publicar `v1` es un cambio incompatible.

## Decisión

La organización dueña es **`solutionserj-tech`**. Las referencias canónicas son:

```yaml
uses: solutionserj-tech/devops-framework/.github/workflows/<workflow>.yml@v1
uses: solutionserj-tech/devops-framework/.github/actions/<action>@v1
```

## Consecuencias

- Las plantillas de `docs/consumer-templates/` y los fixtures copiados de §4, §5 y §6 sustituyen **solo** `KUSKIQTECH` por `solutionserj-tech`. Es la única desviación admitida respecto a la regla 0.5 del plan ("los ejemplos funcionan tal cual"), junto con la de [ADR 0007](0007-proveedor-observabilidad.md).
- Los repositorios consumidores, pilotos incluidos, pueden vivir en `solutionserj-tech` o en otras cuentas: el framework es público ([ADR 0002](0002-visibilidad-y-acceso.md)).
