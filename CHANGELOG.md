# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto sigue [SemVer](https://semver.org/lang/es/); los consumidores fijan el tag mayor móvil (`@v1`).

## [Unreleased]

### Added

- Esqueleto del repositorio según §10 (SDF-20).
- Schema `configs/schemas/config.v1.schema.json` y fixtures válidos e inválidos (SDF-22).
- Resolver de `.devops/config.yml` (`scripts/dist/resolver.cjs`): validación con errores accionables, precedencia de §05 y políticas obligatorias (SDF-23).
- Composite Action `validate-config` con outputs `config` y `matrix`, y workflow `self-test` (SDF-24).
- Defaults mínimos de organización y tipos de proyecto, y política `security-baseline` (SCA y secrets obligatorios).
- ADR de la Fase 0 en `docs/adr/` (SDF-1).
