#!/usr/bin/env bash
# Adapter de Gitleaks: scan.sh <salida> secrets. Contrato en adapters/README.md: se ejecuta en la raíz que se analiza
# y deja uno o más SARIF en $1. Los hallazgos no son un error; no poder analizar, sí.
set -euo pipefail

VERSION=8.30.1
SHA256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb # linux_x64

out="$1" control="$2"
adapter="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bin="$RUNNER_TEMP/gitleaks-$VERSION"

fail() {
  echo "::error title=Gitleaks::$1"
  exit 1
}

[ "$control" = secrets ] || fail "Control no disponible: '$control'. Opciones: secrets."

# En un clon superficial el historial no se analizaría, y el control quedaría en verde.
git rev-parse --verify --quiet HEAD >/dev/null || fail "No es un repositorio Git con commits: no se puede analizar el historial."
[ "$(git rev-parse --is-shallow-repository)" = false ] || fail "El clon es superficial y faltaría historial por analizar. Usa actions/checkout con fetch-depth: 0."

if [ ! -x "$bin/gitleaks" ]; then
  [ "$(uname -sm)" = "Linux x86_64" ] || fail "Solo está disponible en runners Linux x64."
  mkdir -p "$bin"
  curl -fsSL --retry 3 -o "$bin/gitleaks.tar.gz" \
    "https://github.com/gitleaks/gitleaks/releases/download/v$VERSION/gitleaks_${VERSION}_linux_x64.tar.gz"
  echo "$SHA256  $bin/gitleaks.tar.gz" | sha256sum --check --strict --quiet
  tar -xzf "$bin/gitleaks.tar.gz" -C "$bin" gitleaks
fi

# --redact: los valores nunca llegan al log ni al SARIF.
# --ignore-gitleaks-allow: las excepciones van en .gitleaksignore, no en comentarios del código.
scan() {
  local name="$1" mode="$2" log="$out/$1.log"
  shift 2
  "$bin/gitleaks" "$mode" . "$@" --config "$adapter/gitleaks.toml" --redact --ignore-gitleaks-allow \
    --exit-code 0 --no-banner --no-color --report-format sarif --report-path "$out/$name.sarif" 2>&1 | tee "$log"
  # Si git falla, Gitleaks lo anota en el log, pero termina en 0 y sin hallazgos.
  if grep -q "ERR" "$log"; then fail "Gitleaks no pudo completar el análisis ($mode). Revisa el log."; fi
}

# Historial de la referencia que se analiza; no el de otras ramas. Va primero porque, si un
# hallazgo está en los dos análisis, se conserva este, que indica el commit.
scan 1-git git --log-opts="--full-history HEAD"
# Archivos actuales: incluye lo que solo aparece en un commit de merge.
scan 2-dir dir
