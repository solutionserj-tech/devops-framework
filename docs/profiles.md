# Perfiles

Un perfil activa un conjunto coherente de capacidades (§04). Es un punto de partida: cada repositorio puede ajustarlo dentro de las políticas de la organización.

| Perfil | Capacidades | Cuándo utilizarlo |
|---|---|---|
| `basic` | `ci`, `security` | Repositorios nuevos o adopción inicial. |
| `standard` | `ci`, `cd`, `security`, `code-quality` | Aplicaciones con ciclo regular de integración y entrega. |
| `advanced` | Las de `standard`, `observability`, `dora-metrics` | Productos con despliegues frecuentes y métricas de entrega. |
| `infrastructure` | `infrastructure`, `security`, `iac-scan`, `compliance` | Repositorios Terraform, OpenTofu y plataforma. |
| `library` | `ci`, `security`, `release`, `artifact` | Librerías, SDKs y paquetes reutilizables. |

Se definen en [`configs/defaults/profiles/`](../configs/defaults/profiles/). Además de sus capacidades, `advanced` activa `observability.deployment-events` y `observability.dora`, e `infrastructure` activa `security.iac`.

## Elegir y ajustar un perfil

```yaml
framework:
  profile: standard
workflows:
  cd: false              # quita una capacidad del perfil
  variables-scan: true   # añade otra
```

Sin `framework.profile`, se usa el del tipo de proyecto: `library` para `library`, `infrastructure` para `infrastructure` y `basic` para el resto.

## Precedencia

```
organization < project-type < perfil < .devops/config.yml < inputs del workflow
```

Las políticas obligatorias prevalecen sobre todo lo anterior: ningún repositorio puede desactivar `workflows.security`, `security.sca` ni `security.secrets` ([ADR 0005](adr/0005-politicas-obligatorias.md)).

## Qué hace y qué no hace un perfil

- **Activar una capacidad no ejecuta nada por sí solo.** El repositorio necesita además el workflow hijo que la llama: están en las [plantillas de cada perfil](consumer-templates/README.md). `standard` y `advanced` activan `cd`, pero el destino del despliegue lo define cada repositorio en `deployment`.
- **`infrastructure` no incluye CI.** Si el repositorio llama a `ci.yml`, solo corre `resolve`, que deja un aviso. Para usarlo, añade `workflows: { ci: true }`.
- **Capacidades pendientes.** Si el perfil incluye una capacidad que esta versión del framework aún no ofrece, el resolver avisa y continúa. Hoy están disponibles `ci`, `security`, `iac-scan`, que se ejecuta dentro de `security`, `code-quality` y `variables-scan`.

## Versionado

Los perfiles se versionan con el framework: un repositorio fijado a `@v0.3.0` conserva los perfiles de esa versión hasta que la cambie. Cada cambio en un perfil se anota aquí y en el [changelog](../CHANGELOG.md). A partir de `v1.0.0`:

| Cambio en un perfil existente | Versión |
|---|---|
| Quitar una capacidad o activar un control que puede hacer fallar el pipeline | Mayor |
| Añadir un perfil, o una capacidad que requiere un workflow hijo nuevo | Menor |
| Corregir textos o comentarios | Parche |

Mientras el framework esté en `0.x`, una versión menor puede incluir cualquiera de estos cambios.

## Cambios

| Versión | Cambio |
|---|---|
| `v0.3.0` | Primera versión de los cinco perfiles. Hasta `v0.2.0`, `framework.profile` se validaba pero no tenía efecto. |
