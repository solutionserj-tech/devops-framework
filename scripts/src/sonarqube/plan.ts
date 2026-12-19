/**
 * Plan del análisis de SonarQube (§3.5 · SDF-56, ADR 0017): si se analiza, contra qué servidor y
 * con qué propiedades. La misma lógica para SonarQube Cloud y SonarQube Server; lo que cambia es:
 *
 * - Cloud necesita `sonar.organization` y su servidor por defecto es https://sonarcloud.io.
 * - Community Build solo analiza la rama principal: en un PR o en otra rama no se analiza.
 *
 * Las ramas y los PR de Cloud y de las ediciones comerciales los detecta el propio scanner.
 */

export const EDITIONS = ["cloud", "community", "developer", "enterprise", "datacenter"] as const;
export type Edition = (typeof EDITIONS)[number];

export const CLOUD_URL = "https://sonarcloud.io";

export interface SonarConfig {
  enabled?: boolean;
  edition?: Edition;
  organization?: string;
  "project-key"?: string;
}

export interface PlanInput {
  sonarqube: SonarConfig;
  language: string;
  structure: string;
  unit: { name: string; path: string };
  event: string;
  ref: string;
  defaultBranch: string;
  /** owner/repo */
  repository: string;
  /** Variable SONAR_HOST_URL; vacía si no existe. */
  hostUrl: string;
  /** ¿Existe este archivo, relativo a la unidad? Inyectado para las pruebas. */
  exists: (file: string) => boolean;
  /** Archivos de la unidad que cumplen un patrón con un `*` de directorio (p. ej. "*\/target/classes"). */
  glob: (pattern: string) => string[];
}

export type Plan =
  | { action: "skip"; reason: string }
  | { action: "error"; message: string; hint: string }
  | { action: "scan"; hostUrl: string; projectKey: string; args: string[]; warnings: string[] };

/** Archivos de pruebas, que SonarQube trata aparte de las fuentes. */
const TESTS: Record<string, string[]> = {
  node: ["**/*.test.*", "**/*.spec.*", "**/__tests__/**", "test/**", "tests/**"],
  python: ["tests/**", "**/test_*.py", "**/*_test.py"],
  java: ["**/src/test/**"],
};

/** Lo que no es código del proyecto: dependencias, salidas de build e informes. */
const EXCLUDED: Record<string, string[]> = {
  node: ["node_modules/**", "coverage/**", "dist/**", "build/**"],
  python: [".venv/**", "coverage/**", "build/**", "dist/**"],
  java: ["**/target/**"],
};

/** Clave de proyecto válida en SonarQube: letras, dígitos, '-', '_', '.' y ':', con al menos un no dígito. */
export const PROJECT_KEY = /^(?=.*[A-Za-z_.:-])[A-Za-z0-9_.:-]{1,400}$/;

/** Clave por defecto: la que usa SonarQube Cloud al importar un repositorio de GitHub, <owner>_<repo>. */
export function defaultProjectKey(repository: string): string {
  return repository.replace("/", "_");
}

export function projectKey({ sonarqube, repository, structure, unit }: Pick<PlanInput, "sonarqube" | "repository" | "structure" | "unit">): string {
  const base = sonarqube["project-key"] || defaultProjectKey(repository);
  // Monorepo: un proyecto de SonarQube por paquete, como recomienda SonarSource.
  return structure === "monorepo" ? `${base}_${unit.name.replace(/[^A-Za-z0-9_.:-]+/g, "_")}` : base;
}

function isDefaultBranch({ event, ref, defaultBranch }: PlanInput): boolean {
  return event !== "pull_request" && event !== "pull_request_target" && ref === `refs/heads/${defaultBranch}`;
}

export function plan(input: PlanInput): Plan {
  const { sonarqube, language } = input;
  if (sonarqube.enabled !== true) return { action: "skip", reason: "La configuración tiene sonarqube.enabled desactivado." };
  if (sonarqube.edition === "community" && !isDefaultBranch(input)) {
    return {
      action: "skip",
      reason: `SonarQube Community Build solo analiza la rama principal (${input.defaultBranch}): los PR y las demás ramas necesitan Developer Edition o SonarQube Cloud.`,
    };
  }

  const hostUrl = input.hostUrl.trim() || (sonarqube.edition === "cloud" ? CLOUD_URL : "");
  if (!hostUrl) {
    return {
      action: "error",
      message: "Falta la URL del servidor de SonarQube.",
      hint: "Crea la variable SONAR_HOST_URL en el repositorio o en la organización, p. ej. https://sonarqube.example.com.",
    };
  }

  const key = projectKey(input);
  const warnings: string[] = [];
  const args = [`-Dsonar.projectKey=${key}`];
  if (sonarqube.edition === "cloud") args.push(`-Dsonar.organization=${sonarqube.organization}`);
  // El scanner espera el resultado del quality gate y falla si no se cumple.
  args.push("-Dsonar.qualitygate.wait=true");

  // Con sonar-project.properties, el proyecto decide fuentes, pruebas y cobertura.
  if (input.exists("sonar-project.properties")) return { action: "scan", hostUrl, projectKey: key, args, warnings };

  const tests = TESTS[language];
  if (tests) {
    args.push(
      "-Dsonar.sources=.",
      "-Dsonar.tests=.",
      `-Dsonar.exclusions=${[...EXCLUDED[language]!, ...tests].join(",")}`,
      `-Dsonar.test.inclusions=${tests.join(",")}`,
    );
  }

  const coverage = coverageArgs(input);
  if (coverage.missing) warnings.push(coverage.missing);
  args.push(...coverage.args);
  return { action: "scan", hostUrl, projectKey: key, args, warnings };
}

/** Informes de cobertura que deja el control `coverage` de cada stack (setup-project). */
function coverageArgs({ language, exists, glob }: PlanInput): { args: string[]; missing?: string } {
  if (language === "node") {
    return exists("coverage/lcov.info")
      ? { args: ["-Dsonar.javascript.lcov.reportPaths=coverage/lcov.info"] }
      : { args: [], missing: "El script coverage no generó coverage/lcov.info: añade el reporter lcov para que SonarQube reciba la cobertura." };
  }
  if (language === "python") {
    return exists("coverage/coverage.xml")
      ? { args: ["-Dsonar.python.coverage.reportPaths=coverage/coverage.xml"] }
      : { args: [], missing: "No se generó coverage/coverage.xml: SonarQube no recibirá la cobertura." };
  }
  if (language === "java") {
    const reports = [...["target/site/jacoco/jacoco.xml"].filter(exists), ...glob("*/target/site/jacoco/jacoco.xml")];
    const binaries = [...["target/classes"].filter(exists), ...glob("*/target/classes")];
    const args = binaries.length > 0 ? [`-Dsonar.java.binaries=${binaries.join(",")}`] : [];
    return reports.length > 0
      ? { args: [...args, `-Dsonar.coverage.jacoco.xmlReportPaths=${reports.join(",")}`] }
      : { args, missing: "JaCoCo no generó jacoco.xml: SonarQube no recibirá la cobertura." };
  }
  return { args: [] };
}
