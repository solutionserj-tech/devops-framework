# ADR 0016 · Validar variables y secretos sin leer sus valores

- **Estado:** Aceptada
- **Fecha:** 2026-12-17
- **Origen:** §3.4, §6.4
- **Jira:** SDF-57
- **Relacionado:** [ADR 0003](0003-lectura-configs-adapters.md), [ADR 0005](0005-politicas-obligatorias.md)

## Contexto

La Propuesta pide validar nombres, convenciones, presencia y referencias de las variables y secretos, también por entorno, **sin imprimir valores** (§6.4). No dice dónde se declara lo que necesita cada repositorio.

GitHub impone varios límites:

- `GITHUB_TOKEN` no puede listar variables ni secretos.
- Un workflow reutilizable ve las variables (`vars`) de quien lo llama, pero solo recibe sus secretos con `secrets: inherit`, y eso solo funciona si los dos repositorios son de la misma organización o empresa.
- Los secretos y variables de un entorno solo existen en un job con `environment`. Ese job crea el entorno si no existe y aplica sus revisores obligatorios y temporizadores, aunque use `deployment: false`.
- Los logs muestran el `env` de cada paso. Pasar `toJSON(vars)` al runner dejaría a la vista los valores de las variables.

## Decisión

- **Lo que el repositorio necesita se declara en `.devops/config.yml`**, en una sección opcional `variables` con `vars`, `secrets` y `environments.<nombre>.{vars, secrets}`. Solo nombres. El schema impone la convención: MAYÚSCULAS, dígitos y guiones bajos, sin `GITHUB_`.
- **Las referencias se leen de los workflows**: `vars.X` y `secrets.X` en las expresiones `${{ }}` y en las condiciones `if` de `.github/workflows/`. Cada referencia hereda el entorno de su job.
- **La presencia se evalúa en la expresión, no en el runner.** El workflow tiene un hueco por nombre, `vars[nombre] != ''`, y al runner solo llega `true` o `false`. Ningún valor entra en el runner ni en el log. Hay 30 huecos por tipo; del resto se avisa.
- **La presencia de los secretos es opcional** (`check-secrets: true` y `secrets: inherit`): solo es posible en la misma organización o empresa que el framework. Sin ella, se comprueban el nombre y que el secreto esté declarado.
- **`environment-validation.yml` solo valida entornos declarados** y entra en ellos con `deployment: false`. Así no crea un entorno por un nombre mal escrito ni registra despliegues.
- Una variable que falta es un **error**: GitHub la evaluaría como texto vacío sin avisar. Un secreto sin declarar, o un entorno sin declarar, es un **aviso**.

## Consecuencias

- Los repositorios de otra cuenta, como los pilotos de `gh0st1608`, no pueden comprobar la presencia de sus secretos: solo sus nombres y su declaración.
- Validar un entorno protegido espera a sus revisores. Lo natural es ejecutarlo dentro del flujo de despliegue (Fase 5), donde esa aprobación ya se pide.
- No se revisan las variables que leen los scripts del proyecto, solo las expresiones de los workflows.
- Subir el límite de 30 nombres por tipo es cambiar `MAX_NAMES` y regenerar los huecos. Una prueba comprueba que coinciden.
