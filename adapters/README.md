# Adapters

Un adapter conecta el framework con una tecnología concreta (§08). Esta carpeta es para los de seguridad, despliegue, cloud y observabilidad, que llegan en las fases 4 a 6.

```
adapters/
├── security/          # Fase 4
├── deployments/       # Fase 5
├── cloud-providers/   # Fase 5
└── observability/     # Fase 6
```

Los runtimes y gestores de paquetes no están aquí: se definen en la Composite Action [`setup-project`](../.github/actions/setup-project/README.md), sobre las acciones oficiales ([ADR 0011](../docs/adr/0011-adapters-en-yaml.md)).

## Adapters de seguridad

Los ejecuta la Composite Action [`execute-scan`](../.github/actions/execute-scan/README.md) ([ADR 0014](../docs/adr/0014-adapters-seguridad.md)). Cada uno es una carpeta `security/<escáner>/` con un `scan.sh` que:

- se ejecuta en la carpeta que se analiza y recibe en `$1` la carpeta donde deja uno o más `.sarif`, y en `$2` el control si cubre varios;
- descarga una versión fija de la herramienta y comprueba su checksum;
- termina en 0 haya o no hallazgos, falla si no pudo analizar y avisa si el análisis fue parcial;
- nunca escribe valores de secretos, ni en el log ni en el SARIF.

| Escáner | Control | Jira |
|---|---|---|
| `gitleaks` | Secretos, en archivos e historial | SDF-51 |
| `trivy` | `sca`: dependencias · `iac`: infraestructura | SDF-50, SDF-52 |
