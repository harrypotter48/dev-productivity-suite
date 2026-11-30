import { TypeScriptImportParser } from "./TypeScriptImportParser.js";

const parser = new TypeScriptImportParser();

describe("002-check-structure-rules", () => {
  describe("002 TypeScriptImportParser", () => {
    it("RF-8.H1: static import, export-from, dynamic import and require are all counted", async () => {
      const source = [
        'import a from "./a";',
        'export * from "./b";',
        'const c = await import("./c");',
        'const d = require("./d");',
      ].join("\n");
      const result = await parser.parse("x.ts", source);
      expect(result.imports).toEqual([
        { specifier: "./a", line: 1 },
        { specifier: "./b", line: 2 },
        { specifier: "./c", line: 3 },
        { specifier: "./d", line: 4 },
      ]);
    });

    it("RF-8.E1: a type-only import counts", async () => {
      const result = await parser.parse("x.ts", 'import type { X } from "./t";');
      expect(result.imports).toEqual([{ specifier: "./t", line: 1 }]);
    });

    it("RF-8.F1: dynamic import and require with expressions are ignored", async () => {
      const result = await parser.parse("x.ts", "const v = 'a';\nimport(v);\nrequire(v + 'b');");
      expect(result.imports).toEqual([]);
    });

    it("RF-7.S1: an import inside a comment or a string is not an import", async () => {
      const source = '// import x from "./evil"\nconst s = \'import y from "./evil2"\';\n/* require("./evil3") */';
      const result = await parser.parse("x.ts", source);
      expect(result.imports).toEqual([]);
    });

    it("RF-13.H1 (parser): broken syntax is reported with its line", async () => {
      const result = await parser.parse("x.ts", "const ok = 1;\nconst = ;\n");
      expect(result.error).toMatch(/línea 2/);
    });

    it("RF-13.S1 (nesting): extreme nesting ends with a result, not a crash", async () => {
      const deep = "[".repeat(200000) + "]".repeat(200000);
      await expect(parser.parse("x.ts", `const x = ${deep};`)).resolves.toBeDefined();
    });
  });
});
