import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { RequiredCodeRule } from "../domain/entities/CheckConfig.js";
import type { AnalysisResult, CodeFacts } from "../domain/ports/CodeAnalyzer.js";
import { runCheck } from "../application/queries/run-check.js";
import { PicomatchMatcher } from "./check/PicomatchMatcher.js";
import { TypeScriptCodeAnalyzer } from "./check/TypeScriptCodeAnalyzer.js";
import { loadCheckConfig } from "./config/CheckConfigLoader.js";

const analyzer = new TypeScriptCodeAnalyzer();
const facts = async (text: string): Promise<CodeFacts> => {
  const result = await analyzer.analyze("x.ts", text);
  if (result.error !== undefined) throw new Error(result.error);
  return result.facts;
};

let root: string;
const errorsOf = async (body: string) => {
  fs.mkdirSync(path.join(root, ".devbooster"), { recursive: true });
  fs.writeFileSync(path.join(root, ".devbooster", "config.yaml"), `schema: 1\nrules:\n${body}`);
  return ((await loadCheckConfig(root, root)).errors ?? []).join("\n");
};

const requireImport = (module: string): RequiredCodeRule => ({
  id: "must",
  type: "required-code",
  severity: "blocker",
  exclude: [],
  include: ["src/**"],
  require: { import: [module] },
});
const runWithImports = (specifiers: string[], module: string) =>
  runCheck(
    {
      files: { root: async () => "/repo", list: async () => ["src/a.ts"] },
      matcher: new PicomatchMatcher(),
      reader: { read: async () => "" },
      analyzer: {
        analyze: async (): Promise<AnalysisResult> => ({
          facts: { directives: [], calls: [], news: [], members: [], exports: [], imports: specifiers.map(specifier => ({ specifier, line: 1 })) },
        }),
      },
    },
    { schema: 1, rules: [requireImport(module)] },
    "/repo"
  );

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-code-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("003-check-code-rules", () => {
  describe("AMEND-003-A code review hardening", () => {
    it("RF-16.E1 (partial wildcard): a name with * mixed into letters is a config error with its path", async () => {
      const text = await errorsOf(`  - id: a
    type: forbidden-code
    include: ["src/**"]
    forbid:
      call: ["con*"]
`);
      expect(text).toContain("rules[0].forbid.call[0]");
    });

    it("RF-16.E1 (negation): a negated import pattern is a config error with its path", async () => {
      const text = await errorsOf(`  - id: a
    type: required-code
    include: ["src/**"]
    require:
      import: ["!react"]
`);
      expect(text).toContain("rules[0].require.import[0]");
    });

    it("RF-11.E1 (relative prefix): a ./* pattern matches a relative import", async () => {
      const result = await runWithImports(["./foo"], "./*");
      expect(result.findings).toEqual([]);
    });

    it("RF-11.H1 (huge pattern): a very long pattern does not throw and is reported as missing", async () => {
      const result = await runWithImports(["react"], "a".repeat(70000));
      expect(result.findings).toHaveLength(1);
    });

    it("RF-1.H1 (tagged template): a tagged template is a call", async () => {
      const f = await facts("console.log`x`;");
      expect(f.calls).toEqual([{ name: "console.log", line: 1 }]);
    });

    it("RF-3.H1 (import.meta): import.meta.env.KEY is a member", async () => {
      const f = await facts("const k = import.meta.env.KEY;");
      expect(f.members.map(m => m.name)).toContain("import.meta.env.KEY");
    });

    it("RF-5.E1 (escapes): a directive with an escape is not the plain directive", async () => {
      const f = await facts('"use\\x20client";');
      expect(f.directives[0].value).not.toBe("use client");
    });

    it("RF-4.H1 (long chain): a chain of 1500 accesses is analyzed without error", async () => {
      const f = await facts(`x${".a".repeat(1500)};`);
      expect(f.members.length).toBeGreaterThan(1000);
    });
  });
});
