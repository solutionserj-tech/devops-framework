/** Etapa 1: leer config.yml y comprobar que es válido por sí mismo. */
import { errorDiagnostic, type Diagnostic } from "../../shared/diagnostics";
import { fail, succeed, type Result } from "../../shared/result";
import { locateInFile } from "../locate";
import { isPlainObject } from "../paths";
import { findViolations, type Policy } from "../policies";
import type { SchemaValidator } from "../schema";
import { findSchemaIssues } from "../schema-messages";
import { parseYamlSource, type YamlObject } from "../yaml-source";
import { policyIssue } from "./checks";

export function readConfig(text: string, file: string): Result<YamlObject> {
  const source = parseYamlSource(text, file);
  if (source.errors.length) return fail(...source.errors);

  const { data } = source;
  if (isPlainObject(data)) return succeed({ ...source, data });

  const isEmpty = data === null || data === undefined;
  return fail(
    errorDiagnostic({
      keyword: "type",
      message: isEmpty ? `${file} está vacío.` : `${file} debe ser un objeto YAML (clave: valor).`,
      hint: 'Como mínimo: version: "1.0" y project: { name, type }.',
      file,
      line: 1,
    }),
  );
}

/**
 * Errores del archivo frente al schema. Si los hay, se suman las infracciones
 * de política para que el usuario lo corrija todo en una pasada.
 */
export function validateConfig(config: YamlObject, schema: SchemaValidator, policies: readonly Policy[]): Diagnostic[] {
  const schemaIssues = findSchemaIssues(config.data, schema);
  if (!schemaIssues.length) return [];

  const policyIssues = findViolations(config.data, policies).map(policyIssue);
  return [...schemaIssues, ...policyIssues].map((issue) => locateInFile(issue, config));
}
