# Políticas obligatorias

Controles que ningún repositorio consumidor puede debilitar (§09, [ADR 0005](../../docs/adr/0005-politicas-obligatorias.md)). El resolver las aplica después de combinar `organization < project-type < perfil < config.yml < inputs`:

- Si ninguna capa aporta el valor, la política lo fija.
- Si alguna capa lo debilita, el resolver **falla** e indica la clave, el valor permitido y esta política.

## Formato

```yaml
id: security-baseline            # identificador que aparece en los errores
description: Texto opcional.
rules:
  - path: security.sca           # clave de config.yml en notación de puntos
    equals: true                 # valor exigido…
    reason: Por qué es obligatorio (aparece en el error).
  - path: ci.tests.coverage.threshold
    minimum: 70                  # …o mínimo numérico (exactamente uno de los dos)
    reason: Cobertura mínima de la organización.
```

Las excepciones legítimas se gestionan cambiando la política en este repositorio mediante un PR revisado, nunca desde el consumidor.
