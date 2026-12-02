import type { CheckConfig, ForbiddenCodeRule, RequiredCodeRule } from "../../domain/entities/CheckConfig.js";
import type { AnalysisResult, CodeFacts } from "../../domain/ports/CodeAnalyzer.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { runCheck } from "./run-check.js";

const empty: CodeFacts = { directives: [], calls: [], news: [], members: [], exports: [], imports: [] };
const facts = (over: Partial<CodeFacts> = {}): string => JSON.stringify({ ...empty, ...over });

function setup(texts: Record<string, string>) {
  return {
    files: { root: async () => "/repo", list: async () => Object.keys(texts) } as RepositoryFiles,
    matcher: new PicomatchMatcher(),
    reader: {
      read: async (_root: string, file: string) => {
        if (!(file in texts) || texts[file] === "UNREADABLE") throw new Error("no se pudo leer el archivo");
        return texts[file];
      },
    },
    analyzer: {
      analyze: async (_file: string, text: string): Promise<AnalysisResult> =>
        text === "BROKEN" ? { error: "sintaxis inválida" } : { facts: JSON.parse(text) as CodeFacts },
    },
  };
}

const forbidden = (forbid: ForbiddenCodeRule["forbid"], over: Partial<ForbiddenCodeRule> = {}): ForbiddenCodeRule => ({
  id: "no-code",
  type: "forbidden-code",
  severity: "blocker",
  exclude: [],
  include: ["src/**"],
  forbid,
  ...over,
});
const required = (require: RequiredCodeRule["require"], over: Partial<RequiredCodeRule> = {}): RequiredCodeRule => ({
  id: "must-have",
  type: "required-code",
  severity: "blocker",
  exclude: [],
  include: ["src/**"],
  require,
  ...over,
});
const run = (texts: Record<string, string>, ...rules: CheckConfig["rules"]) => runCheck(setup(texts), { schema: 1, rules }, "/repo");
const F = "src/a.ts";

describe("003-check-code-rules", () => {
  describe("forbidden-code", () => {
    it("RF-1.H1: a forbidden call is reported with its file and line", async () => {
      const r = await run({ [F]: facts({ calls: [{ name: "console.log", line: 4 }] }) }, forbidden({ call: ["console.*"] }));
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0]).toMatchObject({ rule: "no-code", file: F, line: 4 });
      expect(r.findings[0].message).toContain("console.log");
    });

    it("RF-1.E1 (rule): two forbidden calls give two findings", async () => {
      const r = await run({ [F]: facts({ calls: [{ name: "a.b", line: 1 }, { name: "a.c", line: 1 }] }) }, forbidden({ call: ["a.*"] }));
      expect(r.findings).toHaveLength(2);
    });

    it("RF-1.F1: a permitted call gives no finding", async () => {
      const r = await run({ [F]: facts({ calls: [{ name: "logger.info", line: 1 }] }) }, forbidden({ call: ["console.*"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-2.H1: a forbidden new is reported", async () => {
      const r = await run({ [F]: facts({ news: [{ name: "Date", line: 2 }] }) }, forbidden({ new: ["Date"] }));
      expect(r.findings[0]).toMatchObject({ file: F, line: 2 });
    });

    it("RF-2.F1: another class is not reported", async () => {
      const r = await run({ [F]: facts({ news: [{ name: "Map", line: 2 }] }) }, forbidden({ new: ["Date"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-3.H1: a forbidden member access is reported", async () => {
      const r = await run({ [F]: facts({ members: [{ name: "document.cookie", line: 3 }] }) }, forbidden({ member: ["document.cookie"] }));
      expect(r.findings[0]).toMatchObject({ file: F, line: 3 });
    });

    it("RF-3.F1: another member is not reported", async () => {
      const r = await run({ [F]: facts({ members: [{ name: "document.title", line: 3 }] }) }, forbidden({ member: ["document.cookie"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-4.F1: a call through an alias is not matched", async () => {
      const r = await run({ [F]: facts({ calls: [{ name: "c.log", line: 1 }] }) }, forbidden({ call: ["console.*"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-5.H1 (rule): a forbidden directive is reported at its line", async () => {
      const r = await run({ [F]: facts({ directives: [{ value: "use client", line: 1 }] }) }, forbidden({ directive: ["use client"] }));
      expect(r.findings[0]).toMatchObject({ file: F, line: 1 });
    });

    it("RF-6.H1: export star and export default are both reported on their lines", async () => {
      const r = await run(
        { [F]: facts({ exports: [{ name: "*", line: 1, kind: "star" }, { name: "default", line: 2, kind: "default" }] }) },
        forbidden({ export: ["star", "default"] })
      );
      expect(r.findings.map(f => f.line)).toEqual([1, 2]);
    });

    it("RF-6.F1 (rule): named exports are not reported", async () => {
      const r = await run({ [F]: facts({ exports: [{ name: "x", line: 1, kind: "named" }] }) }, forbidden({ export: ["star", "default"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-7.H1: several kinds in one rule give one finding per occurrence", async () => {
      const r = await run(
        { [F]: facts({ calls: [{ name: "eval", line: 1 }], news: [{ name: "Date", line: 2 }] }) },
        forbidden({ call: ["eval"], new: ["Date"] })
      );
      expect(r.findings).toHaveLength(2);
    });

    it("RF-7.E1: the same occurrence matching call and member gives one finding per kind", async () => {
      const r = await run(
        { [F]: facts({ calls: [{ name: "console.log", line: 1 }], members: [{ name: "console.log", line: 1 }] }) },
        forbidden({ call: ["console.*"], member: ["console.*"] })
      );
      expect(r.findings).toHaveLength(2);
    });

    it("RF-7.F1: no occurrence gives exit 0", async () => {
      const r = await run({ [F]: facts() }, forbidden({ call: ["eval"] }));
      expect(r).toMatchObject({ findings: [], exitCode: 0 });
    });
  });

  describe("required-code", () => {
    it("RF-9.H1: a file without the directive is reported at line 1", async () => {
      const r = await run({ [F]: facts() }, required({ directive: "use client" }));
      expect(r.findings[0]).toMatchObject({ file: F, line: 1 });
    });

    it("RF-9.E1 (rule): a file with the directive passes", async () => {
      const r = await run({ [F]: facts({ directives: [{ value: "use client", line: 1 }] }) }, required({ directive: "use client" }));
      expect(r.findings).toEqual([]);
    });

    it("RF-9.F1: a different directive does not satisfy the requirement", async () => {
      const r = await run({ [F]: facts({ directives: [{ value: "use server", line: 1 }] }) }, required({ directive: "use client" }));
      expect(r.findings).toHaveLength(1);
    });

    it("RF-10.H1: an export that does not follow the convention is reported on its line", async () => {
      const r = await run({ [F]: facts({ exports: [{ name: "maxSize", line: 3, kind: "named" }] }) }, required({ exports: "UPPER_SNAKE" }));
      expect(r.findings[0]).toMatchObject({ file: F, line: 3 });
      expect(r.findings[0].message).toContain("maxSize");
    });

    it("RF-10.E1: a file without exports passes", async () => {
      const r = await run({ [F]: facts() }, required({ exports: "UPPER_SNAKE" }));
      expect(r.findings).toEqual([]);
    });

    it("RF-10.F1: export default counts as the name default and fails the convention", async () => {
      const r = await run({ [F]: facts({ exports: [{ name: "default", line: 2, kind: "default" }] }) }, required({ exports: "UPPER_SNAKE" }));
      expect(r.findings).toHaveLength(1);
    });

    it("RF-11.H1: a missing import is reported at line 1", async () => {
      const r = await run({ [F]: facts() }, required({ import: ["@/lib/http"] }));
      expect(r.findings[0]).toMatchObject({ file: F, line: 1 });
    });

    it("RF-11.E1 (rule): an import that matches by text passes", async () => {
      const r = await run({ [F]: facts({ imports: [{ specifier: "@/lib/http", line: 1 }] }) }, required({ import: ["@/lib/http"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-11.F1: a similar module name does not satisfy the import", async () => {
      const r = await run({ [F]: facts({ imports: [{ specifier: "@/lib/http-mock", line: 1 }] }) }, required({ import: ["@/lib/http"] }));
      expect(r.findings).toHaveLength(1);
    });

    it("RF-12.H1: a missing call is reported at line 1", async () => {
      const r = await run({ [F]: facts() }, required({ call: ["registerPlugin"] }));
      expect(r.findings[0]).toMatchObject({ file: F, line: 1 });
    });

    it("RF-12.E1: a qualified call satisfies the matching entry", async () => {
      const r = await run({ [F]: facts({ calls: [{ name: "app.registerPlugin", line: 5 }] }) }, required({ call: ["app.registerPlugin"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-12.F1: a name that is not an actual call (comment only) does not satisfy it", async () => {
      const r = await run({ [F]: facts() }, required({ call: ["registerPlugin"] }));
      expect(r.findings).toHaveLength(1);
    });

    it("RF-13.H1: a file that meets every requirement has no findings", async () => {
      const r = await run(
        { [F]: facts({ directives: [{ value: "use client", line: 1 }], calls: [{ name: "registerPlugin", line: 4 }] }) },
        required({ directive: "use client", call: ["registerPlugin"] })
      );
      expect(r.findings).toEqual([]);
    });

    it("RF-13.E1: a file that breaks two requirements gets two findings", async () => {
      const r = await run({ [F]: facts() }, required({ directive: "use client", call: ["registerPlugin"] }));
      expect(r.findings).toHaveLength(2);
    });

    it("RF-13.F1: a file that breaks one requirement gets one finding", async () => {
      const r = await run({ [F]: facts({ directives: [{ value: "use client", line: 1 }] }) }, required({ directive: "use client", call: ["registerPlugin"] }));
      expect(r.findings).toHaveLength(1);
    });
  });

  describe("common", () => {
    it("RF-14.H1: only analyzable files matching include are analyzed", async () => {
      const r = await run({ [F]: facts({ calls: [{ name: "eval", line: 1 }] }), "src/b.css": "UNREADABLE" }, forbidden({ call: ["eval"] }));
      expect(r.findings.map(f => f.file)).toEqual([F]);
    });

    it("RF-14.E1: exclude skips matching files", async () => {
      const r = await run({ "src/a.test.ts": facts({ calls: [{ name: "eval", line: 1 }] }) }, forbidden({ call: ["eval"] }, { exclude: ["**/*.test.ts"] }));
      expect(r.findings).toEqual([]);
    });

    it("RF-14.F1: include matching only non-code files passes without error", async () => {
      const r = await run({ "docs/readme.md": "UNREADABLE" }, forbidden({ call: ["eval"] }, { include: ["docs/**"] }));
      expect(r).toMatchObject({ findings: [], exitCode: 0 });
    });

    it("RF-15.H1: a broken file is a blocker parse-error and the rest still runs", async () => {
      const r = await run({ "src/a.ts": "BROKEN", "src/b.ts": facts({ calls: [{ name: "eval", line: 1 }] }) }, forbidden({ call: ["eval"] }));
      expect(r.findings.find(f => f.rule === "parse-error")).toMatchObject({ severity: "blocker", file: "src/a.ts" });
      expect(r.findings.some(f => f.rule === "no-code" && f.file === "src/b.ts")).toBe(true);
      expect(r.exitCode).toBe(1);
    });

    it("RF-15.E1: two rules reading one broken file give a single parse-error", async () => {
      const r = await run({ [F]: "BROKEN" }, forbidden({ call: ["eval"] }), required({ directive: "use client" }));
      expect(r.findings.filter(f => f.rule === "parse-error")).toHaveLength(1);
    });

    it("RF-15.F1: an unreadable file is a parse-error carrying the reason", async () => {
      const r = await run({ [F]: "UNREADABLE" }, required({ directive: "use client" }));
      expect(r.findings.find(f => f.rule === "parse-error")?.message).toContain("no se pudo leer");
      expect(r.exitCode).toBe(1);
    });

    it("RF-17.H1: message, hint, adr and severity of the rule apply to the new types", async () => {
      const r = await run(
        { [F]: facts({ calls: [{ name: "eval", line: 1 }] }) },
        forbidden({ call: ["eval"] }, { severity: "warn", message: "Sin eval", hint: "Usa JSON.parse", adr: "ADR-7" })
      );
      expect(r.findings[0]).toMatchObject({ severity: "warn", message: "Sin eval", hint: "Usa JSON.parse", adr: "ADR-7" });
      expect(r.exitCode).toBe(0);
    });
  });
});
