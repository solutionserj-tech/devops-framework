# ADR 0005 · Intento de debilitar una política obligatoria

- **Estado:** Aceptada
- **Fecha:** 2026-12-09
- **Origen:** §05, §09, §13
- **Jira:** SDF-14

## Contexto

La precedencia de §5 (`organization < project-type < config.yml < inputs`) permite que el repositorio sobrescriba valores. Las políticas de `configs/policies/` (p. ej. SCA y secrets siempre activos) deben prevalecer. Hay que decidir qué pasa cuando un repositorio intenta desactivarlas.

## Decisión

El resolver **falla** en el job `resolve` con un error accionable que indica:

1. la **clave** afectada y su origen (archivo y línea, o nombre del input);
2. el **valor recibido** y el **valor permitido**;
3. la **política** que lo exige (archivo en `configs/policies/`).

Ejemplo de salida:

```
::error file=.devops/config.yml,line=24::security.secrets.enabled=false no está permitido.
  Valor permitido: true
  Política: configs/policies/security.yml (secrets-scan obligatorio)
```

Se descartó forzar el valor con un *warning*: es silencioso y oculta al equipo que su configuración no se está aplicando.

## Consecuencias

- Un `config.yml` que debilita una política nunca llega a ejecutar ningún job.
- Las excepciones legítimas se gestionan cambiando la política en el framework (vía PR revisado), no desde el consumidor.
