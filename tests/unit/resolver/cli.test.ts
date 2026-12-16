import { describe, expect, it } from "vitest";
import { annotation, humanReadable } from "../../../scripts/src/shared/annotations";

describe("formato de salida para GitHub Actions", () => {
  const d = {
    severity: "error" as const,
    path: "ci.test",
    pointer: "/ci",
    keyword: "additionalProperties",
    message: "Clave desconocida `ci.test`.",
    hint: "Claves permitidas: lint, build, tests.",
    file: ".devops/config.yml",
    line: 4,
    col: 3,
  };

  it("genera una anotación con archivo, línea y columna, escapando saltos de línea y comas", () => {
    expect(annotation(d)).toBe(
      "::error file=.devops/config.yml,line=4,col=3,title=Configuración inválida::Clave desconocida `ci.test`.%0AClaves permitidas: lint, build, tests.",
    );
  });

  it("genera una línea legible para el log", () => {
    expect(humanReadable(d)).toBe(
      "✖ .devops/config.yml:4:3  Clave desconocida `ci.test`.\n    Claves permitidas: lint, build, tests.",
    );
  });
});
