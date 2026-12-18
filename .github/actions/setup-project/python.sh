#!/usr/bin/env bash
# Ejecuta un control en un proyecto Python: python.sh <pip|uv> <control> (ADR 0012).
# Las herramientas (ruff, pytest, pytest-cov) son dependencias del proyecto.
set -euo pipefail

manager="$1" control="$2"
python=(python)
build=(python -m pip wheel --no-deps --wheel-dir dist .)
if [ "$manager" = uv ]; then
  python=(uv run --no-sync python)
  build=(uv build --out-dir dist)
fi

case "$control" in
  lint) command=("${python[@]}" -m ruff check .) ;;
  build) command=("${build[@]}") ;;
  test:unit) command=("${python[@]}" -m pytest tests/unit) ;;
  test:integration) command=("${python[@]}" -m pytest tests/integration) ;;
  test:e2e) command=("${python[@]}" -m pytest tests/e2e) ;;
  coverage) command=("${python[@]}" -m pytest tests/unit --cov --cov-report=term --cov-report=json:coverage/coverage.json --cov-report=xml:coverage/coverage.xml) ;;
  *)
    echo "::error title=setup-project::Control desconocido: $control."
    exit 1
    ;;
esac

echo "> ${command[*]}"
exec "${command[@]}"
