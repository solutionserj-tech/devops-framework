# ADR 0017 · SonarQube Cloud y SonarQube Server con el mismo workflow

- **Estado:** Aceptada
- **Fecha:** 2026-12-18
- **Origen:** §3.5
- **Jira:** SDF-56
- **Relacionado:** [ADR 0009](0009-licencias-sast.md) (resuelve su edición pendiente), [ADR 0010](0010-propiedad-lint-coverage.md) (añade una excepción), [ADR 0003](0003-lectura-configs-adapters.md)

## Contexto

Unos repositorios usan SonarQube Cloud y otros un SonarQube Server con Community Build. La Propuesta pide `sonarqube.yml` con quality gate (§3.5), pero no dice cómo se configura.

Las dos variantes se diferencian en lo que importa al workflow:

- **Cloud** necesita la organización (`sonar.organization`) y su servidor es `https://sonarcloud.io`. Analiza ramas y pull requests.
- **Community Build** solo analiza la rama principal. Las ramas y los pull requests empiezan en Developer Edition.
- Los dos usan la misma acción oficial, `SonarSource/sonarqube-scan-action`, y esperan el quality gate con `sonar.qualitygate.wait=true`. El scanner falla si no se cumple.
- El quality gate por defecto («Sonar way») exige cobertura en el código nuevo. Sin informe de cobertura, la cuenta como 0 % y falla.
- `secrets: inherit` solo funciona en la misma organización o empresa ([ADR 0016](0016-variables-sin-valores.md)).

## Decisión

- **Sección `sonarqube` en `.devops/config.yml`:** `enabled`, `edition` (`cloud`, `community`, `developer`, `enterprise` o `datacenter`), `organization`, obligatoria con `cloud`, y `project-key`, opcional. Por defecto, la clave es `<owner>_<repo>`, la que usa SonarQube Cloud al importar un repositorio de GitHub. En un monorepo se añade `_<paquete>`: un proyecto de SonarQube por paquete.
- **Un solo workflow, `sonarqube.yml`, para todas las ediciones.** La acción `sonarqube-scan` decide con el motor `scripts/dist/sonarqube.cjs`:
  - Con `community`, solo analiza en la rama principal. En un PR o en otra rama no analiza y lo explica en un aviso.
  - El servidor sale de la variable `SONAR_HOST_URL`. Con `cloud`, si no existe, se usa `https://sonarcloud.io`. Con las demás ediciones es obligatoria.
  - Las ramas y los PR de Cloud y de las ediciones comerciales los detecta el propio scanner.
- **El token se pasa explícitamente** (`secrets: { SONAR_TOKEN: ... }`), no con `secrets: inherit`, para que funcione también desde otra organización o cuenta. Solo llega al paso del scanner.
- **El job de SonarQube ejecuta él mismo el control `coverage`** y envía su informe: `coverage/lcov.info` en Node, `coverage/coverage.xml` en Python y `jacoco.xml` en Java. Es una excepción al [ADR 0010](0010-propiedad-lint-coverage.md): con CI activo, la cobertura se mide dos veces. El umbral sigue siendo el de CI (`ci.tests.coverage.threshold`). SonarQube aplica el suyo en su quality gate.
- **Fuentes y pruebas por stack:** el framework separa las pruebas de las fuentes y excluye dependencias, builds e informes. Si el proyecto tiene `sonar-project.properties`, el framework solo pasa la clave, la organización y la espera del quality gate. El archivo decide el resto.
- **Runner configurable** (`runs-on`): un servidor que no es accesible desde internet necesita un runner propio en su red.

## Consecuencias

- Python genera además `coverage/coverage.xml`. Los proyectos Node que activan SonarQube necesitan que su script `coverage` deje `coverage/lcov.info`. Si falta, el análisis sigue con un aviso, pero el quality gate probablemente falle.
- Con Community Build, los PR no tienen análisis de SonarQube. Sus problemas aparecen al llegar a la rama principal.
- La cobertura se calcula dos veces cuando CI y SonarQube están activos. Es el precio de no depender de artifacts entre ejecuciones de workflows distintos.
- El self-test analiza un fixture contra SonarQube Community en un contenedor. SonarQube Cloud solo se puede probar con una cuenta y un token reales.
