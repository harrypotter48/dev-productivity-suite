import { TypeScriptCodeAnalyzer } from "./TypeScriptCodeAnalyzer.js";

const analyzer = new TypeScriptCodeAnalyzer();
const facts = async (text: string, file = "x.ts") => {
  const result = await analyzer.analyze(file, text);
  if (result.error !== undefined) throw new Error(result.error);
  return result.facts;
};
const names = (list: Array<{ name: string }>) => list.map(f => f.name);

describe("003-check-code-rules", () => {
  describe("TypeScriptCodeAnalyzer", () => {
    it("RF-4.H1: a property chain is reported with its full text and its leading segments", async () => {
      const f = await facts("const k = process.env.KEY;");
      expect(f.members).toEqual(expect.arrayContaining([{ name: "process.env.KEY", line: 1 }, { name: "process.env", line: 1 }]));
    });

    it("RF-4.E1: element access and optional chaining normalize to a.b", async () => {
      const f = await facts('document["cookie"];\ndocument?.cookie;');
      expect(f.members.filter(m => m.name === "document.cookie").map(m => m.line)).toEqual([1, 2]);
    });

    it("RF-4.F1 (no base): an access whose base is a call has no name", async () => {
      const f = await facts("foo().bar;");
      expect(names(f.members)).toEqual([]);
    });

    it("RF-1.E1: two calls on one line are two facts", async () => {
      const f = await facts("a.b(); a.c();");
      expect(names(f.calls)).toEqual(["a.b", "a.c"]);
    });

    it("RF-2.E1: new without parentheses is a fact", async () => {
      const f = await facts("const d = new Date;");
      expect(f.news).toEqual([{ name: "Date", line: 1 }]);
    });

    it("RF-3.E1: an assignment target counts as a member", async () => {
      const f = await facts('document.cookie = "a=b";');
      expect(names(f.members)).toContain("document.cookie");
    });

    it("RF-5.H1: a directive in the prologue is reported with its line", async () => {
      const f = await facts('"use client";\nconsole.log(1);');
      expect(f.directives).toEqual([{ value: "use client", line: 1 }]);
    });

    it("RF-5.E1: comments before the directive do not move it out of the prologue", async () => {
      const f = await facts('// c\n/* x */\n"use client";');
      expect(f.directives).toEqual([{ value: "use client", line: 3 }]);
    });

    it("RF-5.F1: the same string after other code is not a directive", async () => {
      const f = await facts('const x = 1;\n"use client";');
      expect(f.directives).toEqual([]);
    });

    it("RF-9.E1: single-quoted directives are directives", async () => {
      const f = await facts("'use client';");
      expect(f.directives[0].value).toBe("use client");
    });

    it("RF-6.E1: export * as, export-as-default and named exports are classified", async () => {
      const f = await facts('export * as ns from "./a";\nexport { x as default };\nexport { y };\nexport const z = 1;');
      expect(f.exports.map(e => e.kind)).toEqual(["star", "default", "named", "named"]);
      expect(f.exports.filter(e => e.kind === "named").map(e => e.name)).toEqual(["y", "z"]);
    });

    it("RF-6.H1 (default): export default of an expression, function or class is default", async () => {
      const f = await facts("export default function foo() {}");
      expect(f.exports).toEqual([{ name: "default", line: 1, kind: "default" }]);
    });

    it("RF-8.H1: a call inside a comment is not a fact", async () => {
      const f = await facts("// console.log(1)\n/* console.log(2) */");
      expect(f.calls).toEqual([]);
    });

    it("RF-8.E1: a call inside a string or template text is not a fact", async () => {
      const f = await facts("const s = \"console.log(1)\"; const t = `console.log(2)`;");
      expect(f.calls).toEqual([]);
    });

    it("RF-8.F1: a call inside a template expression is code", async () => {
      const f = await facts("const t = `${console.log(1)}`;");
      expect(names(f.calls)).toEqual(["console.log"]);
    });

    it("RF-8.S1: dangerous-looking text in a string is only read", async () => {
      const f = await facts("const s = 'eval(\"process.exit(1)\")';");
      expect(f.calls).toEqual([]);
    });

    it("RF-15.S1 (nesting): extreme nesting ends with a result, not a crash", async () => {
      const deep = "[".repeat(200000) + "]".repeat(200000);
      await expect(analyzer.analyze("x.ts", `const x = ${deep};`)).resolves.toBeDefined();
    });

    it("RF-15.H1 (analyzer): broken syntax is an error with its line", async () => {
      const result = await analyzer.analyze("x.ts", "const ok = 1;\nconst = ;\n");
      expect(result.error).toMatch(/línea 2/);
    });

    it("RF-11.E1 (imports): static, dynamic and require imports are part of the facts", async () => {
      const f = await facts('import a from "./a";\nconst b = await import("./b");\nconst c = require("./c");');
      expect(f.imports.map(i => i.specifier)).toEqual(["./a", "./b", "./c"]);
    });
  });
});
