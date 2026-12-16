# ADR 0013 · Controles de CI en proyectos Maven

- **Estado:** Aceptada
- **Fecha:** 2026-12-16
- **Origen:** §08.1, §13
- **Relacionado:** [ADR 0010](0010-propiedad-lint-coverage.md), [ADR 0012](0012-controles-python.md)

## Contexto

Maven tampoco tiene scripts con el nombre de cada control, pero sí un ciclo de vida estándar. Además, termina con éxito cuando no hay nada que ejecutar: un proyecto sin pruebas de integración pasaría ese control sin haber probado nada.

## Decisión

- El framework fija **un comando por control**, en `setup-project/maven.sh`:

  | Control | Comando |
  |---|---|
  | `lint` | `mvn checkstyle:check` |
  | `build` | `mvn package -DskipTests` |
  | `test:unit` | `mvn test` (Surefire) |
  | `test:integration` | `mvn verify` (Failsafe) |
  | `test:e2e` | `mvn verify -Pe2e` |
  | `coverage` | `mvn test` con JaCoCo |

- Un control de pruebas **falla si no ejecutó ninguna**, o si no existe el perfil `e2e`.
- La versión de Maven se fija con **Maven Wrapper**, el mecanismo estándar. `packageManager.version` se rechaza en vez de ignorarse.
- `coverage` suma las líneas de todos los módulos y escribe `coverage/coverage-summary.json`, el formato que `check-coverage` ya lee.

## Alternativas descartadas

- **`mvn failsafe:integration-test`**: evita repetir las pruebas unitarias, pero se salta lo que el proyecto enlaza a `pre-integration-test`, como arrancar una base de datos.
- **`mvn validate` como `lint`**: permite cualquier linter enlazado a esa fase, pero pasa sin revisar nada si no hay ninguno.
- **`mvn dependency:go-offline` antes de cada control**: llenaría la caché de una vez, pero falla en proyectos multimódulo cuyos módulos dependen entre sí.

## Consecuencias

- `test:integration` y `test:e2e` repiten las pruebas unitarias.
- Todos los jobs comparten la clave de caché, y la guarda el primero que termina: los demás pueden descargar algunas dependencias en cada ejecución.
- Un proyecto que use otro linter (Spotless, PMD) no está cubierto; habrá que ampliar esta decisión.
