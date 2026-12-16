#!/usr/bin/env bash
# Ejecuta un control en un proyecto Maven: maven.sh <control> (ADR 0013).
# Maven termina bien aunque no haya nada que ejecutar; aquí eso es un error,
# igual que un script ausente en Node.js.
set -euo pipefail

control="$1"

fail() { echo "::error title=$control::$1"; exit 1; }

maven() {
  local mvn=(mvn)
  if [ -f mvnw ]; then mvn=(bash ./mvnw); fi
  echo "> ${mvn[*]} $*"
  "${mvn[@]}" --batch-mode --no-transfer-progress "$@"
}

# Reportes de todos los módulos cuya ruta coincide con el patrón.
reports() { find . -path "$1" -type f; }

jacoco=org.jacoco:jacoco-maven-plugin

case "$control" in
  lint) maven checkstyle:check ;;
  build) maven package -DskipTests ;;
  test:unit)
    maven test
    [ -n "$(reports '*/target/surefire-reports/TEST-*.xml')" ] ||
      fail "No se ejecutó ninguna prueba unitaria. Surefire busca clases *Test en src/test/java."
    ;;
  test:integration)
    maven verify
    [ -n "$(reports '*/target/failsafe-reports/TEST-*.xml')" ] ||
      fail "No se ejecutó ninguna prueba de integración. Añade maven-failsafe-plugin al pom.xml, con los goals integration-test y verify, y clases *IT."
    ;;
  test:e2e)
    log="$(mktemp)"
    maven verify -Pe2e | tee "$log"
    # Maven solo avisa si el perfil no existe.
    if grep -q 'profile "e2e" could not be activated' "$log"; then
      fail "El pom.xml no define el perfil e2e. Configura en él las pruebas end-to-end."
    fi
    ;;
  coverage)
    maven "$jacoco:prepare-agent" test "$jacoco:report"
    # Suma los módulos y lo deja en el formato que lee check-coverage. Trunca: 79,996 % no llega a 80 %.
    mkdir -p coverage
    reports '*/target/site/jacoco/jacoco.csv' | tr '\n' '\0' | xargs -0 -r cat |
      awk -F, '$(NF-5) ~ /^[0-9]+$/ { missed += $(NF-5); covered += $(NF-4) } # LINE_MISSED, LINE_COVERED
        END {
          if (missed + covered == 0) exit 1
          printf "{\"total\":{\"lines\":{\"pct\":%.2f}}}\n", int(10000 * covered / (missed + covered)) / 100
        }' > coverage/coverage-summary.json ||
      fail "JaCoCo no generó cobertura. Comprueba que hay pruebas unitarias y, si configuras argLine en Surefire, que empieza por @{argLine}."
    ;;
  *) fail "Control desconocido: $control." ;;
esac
