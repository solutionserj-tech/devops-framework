#!/usr/bin/env bash
# Adapter de Trivy: scan.sh <salida> <sca|iac>. Contrato en adapters/README.md.
#   sca  dependencias vulnerables, según los lockfiles y manifiestos
#   iac  configuración insegura en Terraform, OpenTofu, Kubernetes, Dockerfile…
set -euo pipefail

VERSION=0.77.0
SHA256=c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6 # Linux-64bit

out="$1" control="$2"
adapter="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bin="$RUNNER_TEMP/trivy-$VERSION"

fail() {
  echo "::error title=Trivy::$1"
  exit 1
}

case "$control" in
  sca)
    command=(filesystem . --scanners vuln) files="Number of language-specific files"
    nothing="No hay lockfiles ni manifiestos de dependencias que analizar. Si el proyecto tiene dependencias, sube su lockfile."
    ;;
  iac)
    command=(config .) files="Detected config files"
    nothing="No hay archivos de infraestructura que analizar."
    ;;
  *) fail "Control no disponible: '$control'. Opciones: sca, iac." ;;
esac

if [ ! -x "$bin/trivy" ]; then
  [ "$(uname -sm)" = "Linux x86_64" ] || fail "Solo está disponible en runners Linux x64."
  mkdir -p "$bin"
  curl -fsSL --retry 3 -o "$bin/trivy.tar.gz" \
    "https://github.com/aquasecurity/trivy/releases/download/v$VERSION/trivy_${VERSION}_Linux-64bit.tar.gz"
  echo "$SHA256  $bin/trivy.tar.gz" | sha256sum --check --strict --quiet
  tar -xzf "$bin/trivy.tar.gz" -C "$bin" trivy
fi

warn() {
  echo "::warning title=Trivy ($control)::$1"
  echo "⚠️ $1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
}

# --debug: solo ahí indica las dependencias de Maven que no pudo resolver. En el log del job no se muestra.
"$bin/trivy" "${command[@]}" --config "$adapter/trivy.yaml" --cache-dir "$RUNNER_TEMP/trivy-cache" \
  --format sarif --output "$out/trivy.sarif" --skip-version-check --disable-telemetry --debug 2>&1 |
  tee "$out/trivy.log" | sed $'/\tDEBUG\t/d'

# En estos casos Trivy termina bien: se avisa para que no parezca que se revisó todo.
if ! grep -qE "${files}[[:space:]]+num=[1-9]" "$out/trivy.log"; then
  warn "$nothing"
fi
if grep -qF "was not found in local/remote repositories" "$out/trivy.log"; then
  warn "No se pudieron resolver algunas dependencias de Maven: sus dependencias transitivas no se analizaron."
fi
