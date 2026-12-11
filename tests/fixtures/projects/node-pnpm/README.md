# Fixture `node-pnpm`

Proyecto mínimo Node + pnpm para probar las acciones de CI sin red: los scripts son
comandos `node -e` y `scripts/coverage.cjs` escribe un reporte json-summary con el
porcentaje de `COVERAGE_PCT` (85 por defecto). No define `test:integration`, para
probar el error de script ausente.
