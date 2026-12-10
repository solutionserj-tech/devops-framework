import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { expectFail, expectOk, repoRoot, run } from "./helpers";

const dir = (kind: string) => path.join(repoRoot, "tests", "fixtures", "configs", kind);
const files = (kind: string) => readdirSync(dir(kind)).filter((f) => f.endsWith(".yml"));

describe("fixtures válidos (incluye §04 y §05 literales)", () => {
  it.each(files("valid"))("%s se resuelve", (file) => {
    expectOk(run(readFileSync(path.join(dir("valid"), file), "utf8")));
  });
});

describe("fixtures inválidos", () => {
  it.each(files("invalid"))("%s falla con el error declarado en su cabecera", (file) => {
    const text = readFileSync(path.join(dir("invalid"), file), "utf8");
    const expected = /# expect: instancePath="([^"]*)" keyword=(\w+)/.exec(text);
    expect(expected, "el fixture debe declarar '# expect:'").not.toBeNull();
    const { errors } = expectFail(run(text));
    expect(errors).toContainEqual(expect.objectContaining({ pointer: expected![1], keyword: expected![2] }));
    for (const e of errors) {
      expect(e.file).toBe(".devops/config.yml");
      expect(e.line).toBeGreaterThan(0);
    }
  });
});
