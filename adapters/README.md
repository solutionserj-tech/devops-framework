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
