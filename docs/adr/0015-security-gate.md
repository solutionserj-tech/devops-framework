# ADR 0015 · Security gate

- **Estado:** Aceptada
- **Fecha:** 2026-12-17
- **Origen:** §3.2, §09, §13
- **Jira:** SDF-53
- **Relacionado:** [ADR 0005](0005-politicas-obligatorias.md), [ADR 0009](0009-licencias-sast.md), [ADR 0014](0014-adapters-seguridad.md)

## Contexto

Los controles de seguridad cuentan hallazgos, pero no deciden si bloquean. Hace falta un criterio único para todos los repositorios.

## Decisión

- Bloquean las severidades de `gate.block` en `configs/policies/security.yml`: **`critical` y `high`**. Las demás solo informan. Empezar también con `medium` pararía a los equipos por problemas de poco riesgo.
- Un hallazgo **sin severidad bloquea siempre**. Es el caso de los secretos.
- **Un resultado que falta también bloquea.** Los controles obligatorios son las reglas `security.<control>: true` de la misma política; quien llama añade los demás que ejecutó.
- Bloquea aunque no haya versión corregida: el equipo decide si acepta el riesgo y lo anota en `.trivyignore`, con motivo y fecha límite.
- Cada SARIF se llama como su control (`sca.sarif`), no como la herramienta. Así se puede cambiar de escáner sin tocar el gate.

## Consecuencias

- Una vulnerabilidad nueva puede bloquear un PR que no tocó las dependencias.
- Cambiar los umbrales es un PR en este repositorio y llega a todos los consumidores con la siguiente versión.
