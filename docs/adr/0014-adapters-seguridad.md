# ADR 0014 · Adapters de seguridad y detección de secretos

- **Estado:** Aceptada
- **Fecha:** 2026-12-17
- **Origen:** §3.2, §08, §10, §13 (criterio #7)
- **Jira:** SDF-54, SDF-51, SDF-50, SDF-52
- **Relacionado:** [ADR 0003](0003-lectura-configs-adapters.md), [ADR 0005](0005-politicas-obligatorias.md), [ADR 0009](0009-licencias-sast.md), [ADR 0011](0011-adapters-en-yaml.md)

## Contexto

Cada escáner tiene su instalación, sus opciones y su forma de indicar hallazgos. El gate necesita una salida común. La detección de secretos es además obligatoria (ADR 0005): un repositorio no debe poder apagarla, pero Gitleaks lee por defecto el `.gitleaks.toml` del propio repositorio y los comentarios `gitleaks:allow`.

## Decisión

### Adapters

- Cada escáner es un script `adapters/security/<escáner>/scan.sh` que ejecuta la Composite Action `execute-scan`. Esta une y normaliza los SARIF, los resume y cuenta los hallazgos.
- **Un hallazgo no es un error de la acción.** Quien la llama decide si bloquea. No poder analizar sí es un error: un control que no se ejecutó no puede quedar en verde.
- La herramienta se descarga en una versión fija y con checksum verificado.

### Secretos

- Se usa el binario de **Gitleaks**. `gitleaks-action` exige una licencia en las organizaciones.
- Se analizan el historial de la referencia y los archivos actuales. El historial de otras ramas no cuenta.
- Se aplican siempre las reglas del framework. Se ignoran el `.gitleaks.toml` del repositorio y los comentarios `gitleaks:allow`.
- Las excepciones van en `.gitleaksignore`, con una línea `archivo:regla:línea` por hallazgo. Quedan a la vista en el PR que las añade.
- Los valores nunca se escriben. Del commit solo se conserva el SHA, porque su mensaje también puede contener el secreto.
- `secrets-scan.yml` bloquea con cualquier hallazgo, sin umbral: los secretos no tienen severidad.

### Dependencias e infraestructura

- Se usa **Trivy** para los dos controles. Cubre todos los stacks y no necesita cuenta, al contrario que Snyk.
- Se descarga el binario con checksum y no `trivy-action`: en marzo de 2026 se comprometieron sus tags y una versión de Trivy.
- Se ignora el `trivy.yaml` del repositorio. Las excepciones van en `.trivyignore`.
- `sca.yml` e `iac-scan.yml` no bloquean: informan de la severidad y `security-gate.yml` aplica los umbrales de la política (SDF-53).

## Consecuencias

- Un repositorio con secretos antiguos en el historial falla al adoptar el control. Debe revocarlos y anotarlos en `.gitleaksignore`.
- Un repositorio que necesite una regla propia la propone en el framework.
- Las actualizaciones de Gitleaks son cambios de este repositorio: versión y checksum en `scan.sh`. Lo mismo para Trivy.
- Trivy respeta los comentarios `trivy:ignore` en Terraform y no permite desactivarlos. Se ven en el PR que los añade.
- En Maven, Trivy descarga los `pom.xml` de Maven Central para conocer las dependencias transitivas. Si el repositorio limita las peticiones, el control falla; si una dependencia no se encuentra, avisa.
- Solo hay soporte para runners Linux x64.
