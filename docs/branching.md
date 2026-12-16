# Estrategias de ramas

El framework traduce el evento y la rama de cada ejecución a una **intención** (§8.2). Los workflows consultan esa intención en lugar de repetir reglas de ramas. La devuelve `validate-config` en su output `intent`, y aparece en el job summary.

```yaml
branching:
  strategy: github-flow    # git-flow | github-flow | trunk-based | custom
```

Sin configurar, se usa `github-flow`.

## Intenciones por estrategia

| Ejecución | `git-flow` | `github-flow` | `trunk-based` |
|---|---|---|---|
| Push a `main` | `production-release` | `production-release` | `integrate` |
| Push a `trunk` | `validate` | `validate` | `integrate` |
| Push a `develop` | `integrate` | `validate` | `validate` |
| Push a `release/*` | `release-candidate` | `validate` | `validate` |
| Push a `hotfix/*` | `hotfix` | `validate` | `validate` |
| Release o tag | `production-release` | `production-release` | `release` |
| Pull request, otra rama o `schedule` | `validate` | `validate` | `validate` |

Una ejecución manual (`workflow_dispatch`) equivale a un push a la misma rama o tag.

## Reglas propias

```yaml
branching:
  strategy: custom
  rules:
    - branch: main
      events: [push]
      intent: production-release
    - branch: "release/*"
      events: [push]
      intent: release-candidate
    - branch: "*"
      events: [pull_request]
      intent: validate
```

- Las reglas se evalúan en orden y gana la primera que coincide. Si ninguna coincide, la intención queda vacía.
- `*` equivale a cualquier texto, incluido `/`. El resto del patrón es literal.
- Sin `events`, la regla aplica a todos los eventos, **incluidos los pull requests**. En las reglas que publican, indica siempre `events`.
- En un pull request cuenta la **rama destino**. La de origen la elige quien abre el PR, también desde un fork, así que no influye.
- Un tag se trata como el evento `release`.

La intención informa, pero no autoriza: los despliegues se protegen además con las aprobaciones de los GitHub Environments.
