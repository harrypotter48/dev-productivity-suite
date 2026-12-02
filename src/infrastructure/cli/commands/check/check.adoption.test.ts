import type { CheckConfig, ForbiddenCodeRule, FileNamingRule } from "../../../../domain/entities/CheckConfig.js";
import type { AnalysisResult, CodeFacts } from "../../../../domain/ports/CodeAnalyzer.js";
import type { FileChange, RepositoryChanges } from "../../../../domain/ports/RepositoryChanges.js";
import { PicomatchMatcher } from "../../../check/PicomatchMatcher.js";
import { executeCheck, type CheckCommandPorts } from "./check.js";

const empty: CodeFacts = { directives: [], calls: [], news: [], members: [], exports: [], imports: [] };
const call = JSON.stringify({ ...empty, calls: [{ name: "eval", line: 3 }] });
const forbidden = (over: Record<string, unknown> = {}): ForbiddenCodeRule =>
  ({ id: "no-eval", type: "forbidden-code", severity: "blocker", exclude: [], include: ["src/**"], forbid: { call: ["eval"] }, ...over }) as ForbiddenCodeRule;
const naming: FileNamingRule = { id: "r", type: "file-naming", severity: "blocker", exclude: [], include: ["src/hooks/**"], patterns: ["*.hook.ts"] };

function setup(opts: { rules: CheckConfig["rules"]; texts?: Record<string, string>; changes?: RepositoryChanges }) {
  const texts = opts.texts ?? { "src/a.ts": call };
  const out: string[] = [];
  const err: string[] = [];
  const ports: CheckCommandPorts = {
    files: { root: async () => "/repo", list: async () => Object.keys(texts) },
    matcher: new PicomatchMatcher(),
    reader: { read: async (_r: string, f: string) => texts[f] },
    analyzer: { analyze: async (_f: string, t: string): Promise<AnalysisResult> => ({ facts: JSON.parse(t) as CodeFacts }) },
    loadConfig: async () => ({ config: { schema: 1, rules: opts.rules } }),
    changes: opts.changes,
    today: () => "2026-11-30",
  };
  const run = (options: { format?: string; changed?: boolean; base?: string } = {}) =>
    executeCheck(options, "/repo", ports, { stdout: t => void out.push(t), stderr: t => void err.push(t) });
  return { run, out: () => out.join(""), err: () => err.join("") };
}
const changesOf = (entries: Record<string, FileChange>): RepositoryChanges => ({ changedSince: async () => new Map(Object.entries(entries)) });
const ALL: FileChange = { all: true, added: [] };

describe("005-check-adoption", () => {
  describe("check command adoption output", () => {
    it("RF-17.H1: the text output without the new features is exactly the previous one", async () => {
      const t = setup({ rules: [naming], texts: { "src/hooks/a.ts": JSON.stringify(empty) } });
      expect(await t.run()).toBe(1);
      expect(t.out()).toBe(
        "src/hooks/a.ts\n  blocker  r  línea 1  El nombre a.ts no cumple la regla r.\n    Sugerencia: Patrones aceptados: *.hook.ts\n\nResumen: 1 blocker, 0 warn, 0 info\n"
      );
    });

    it("RF-17.E1: the JSON without findings and without notices keeps its previous shape", async () => {
      const t = setup({ rules: [forbidden()], texts: { "src/a.ts": JSON.stringify(empty) } });
      await t.run({ format: "json" });
      expect(JSON.parse(t.out())).toEqual({ schema: 1, findings: [], summary: { blocker: 0, warn: 0, info: 0 } });
    });

    it("RF-9.H1: a Avisos block precedes the summary and lists the downgrade and the ignore", async () => {
      const rule = forbidden({ severity: "warn", reason: "migración", ignore: [{ files: ["src/legacy/**"], reason: "se elimina" }] });
      const t = setup({ rules: [rule] });
      await t.run();
      const text = t.out();
      expect(text.indexOf("Avisos")).toBeGreaterThan(-1);
      expect(text.indexOf("Avisos")).toBeLessThan(text.indexOf("Resumen"));
      expect(text).toContain("migración");
      expect(text).toContain("se elimina");
    });

    it("RF-9.E1: the JSON notices carry kind, rule, message and the fields of each notice", async () => {
      const t = setup({ rules: [forbidden({ severity: "warn", reason: "migración", until: "2027-01-01" })] });
      await t.run({ format: "json" });
      const notice = JSON.parse(t.out()).notices[0];
      expect(notice).toMatchObject({ kind: "downgrade", rule: "no-eval", reason: "migración", until: "2027-01-01" });
      expect(typeof notice.message).toBe("string");
    });

    it("RF-9.F1: without notices there is no Avisos block and no notices field", async () => {
      const text = setup({ rules: [forbidden()] });
      await text.run();
      expect(text.out()).not.toContain("Avisos");
      const json = setup({ rules: [forbidden()] });
      await json.run({ format: "json" });
      expect(json.out()).not.toContain("notices");
    });

    it("RF-9.S1: a reason with control characters is escaped in text and stays valid JSON", async () => {
      const reason = "motivo\nlínea\u0007";
      const text = setup({ rules: [forbidden({ severity: "warn", reason })] });
      await text.run();
      expect(text.out()).not.toContain("motivo\nlínea");
      expect(text.out()).toContain("motivo\\u000alínea\\u0007");
      const json = setup({ rules: [forbidden({ severity: "warn", reason })] });
      await json.run({ format: "json" });
      expect(JSON.parse(json.out()).notices[0].reason).toBe(reason);
    });

    it("RF-3.S1: the same escaping applies to the downgrade notice", async () => {
      const t = setup({ rules: [forbidden({ severity: "warn", reason: "a\nb" })] });
      await t.run();
      expect(t.out()).not.toContain("a\nb");
    });

    it("RF-12.E1: with --base a pre-existing finding is marked in text", async () => {
      const t = setup({ rules: [forbidden()], changes: changesOf({}) });
      await t.run({ base: "main" });
      expect(t.out()).toContain("(preexistente)");
    });

    it("RF-12.H1: with --base and JSON each finding says introduced", async () => {
      const t = setup({ rules: [forbidden()], changes: changesOf({ "src/a.ts": ALL }) });
      await t.run({ format: "json", base: "main" });
      expect(JSON.parse(t.out()).findings[0].introduced).toBe(true);
    });

    it("RF-12.F1: without --base no finding carries introduced", async () => {
      const t = setup({ rules: [forbidden()], changes: changesOf({ "src/a.ts": ALL }) });
      await t.run({ format: "json" });
      expect(JSON.parse(t.out()).findings[0]).not.toHaveProperty("introduced");
    });

    it("RF-15.H1 (cli): the summary separates introduced from pre-existing and an introduced blocker exits 1", async () => {
      const t = setup({ rules: [forbidden()], changes: changesOf({ "src/a.ts": ALL }) });
      expect(await t.run({ base: "main" })).toBe(1);
      expect(t.out()).toContain("introducidos");
      expect(t.out()).toContain("preexistentes");
    });

    it("RF-15.E1 (cli): only pre-existing blockers exit 0 and the JSON summary separates them", async () => {
      const t = setup({ rules: [forbidden()], changes: changesOf({}) });
      expect(await t.run({ format: "json", base: "main" })).toBe(0);
      const summary = JSON.parse(t.out()).summary;
      expect(summary.preexisting.blocker).toBe(1);
      expect(summary.introduced.blocker).toBe(0);
    });

    it("RF-10.H1 (cli): --changed reports only findings of changed files", async () => {
      const texts = { "src/a.ts": call, "src/b.ts": call };
      const t = setup({ rules: [forbidden()], texts, changes: changesOf({ "src/b.ts": ALL }) });
      await t.run({ format: "json", changed: true });
      expect(JSON.parse(t.out()).findings.map((f: { file: string }) => f.file)).toEqual(["src/b.ts"]);
    });

    it("RF-10.F1 (cli): --changed without changes exits 0", async () => {
      const t = setup({ rules: [forbidden()], changes: changesOf({}) });
      expect(await t.run({ changed: true })).toBe(0);
    });

    it("RF-16.H1: a reference that cannot be resolved is exit 2 with the cause and an empty stdout", async () => {
      const changes: RepositoryChanges = { changedSince: async () => { throw new Error("La referencia no-existe no existe"); } };
      const t = setup({ rules: [forbidden()], changes });
      expect(await t.run({ base: "no-existe" })).toBe(2);
      expect(t.err()).toContain("no-existe");
      expect(t.out()).toBe("");
    });

    it("RF-16.F1 (cli): a Git failure while computing changes is exit 2 without a partial result", async () => {
      const changes: RepositoryChanges = { changedSince: async () => { throw new Error("fatal: git falló"); } };
      const t = setup({ rules: [forbidden()], changes });
      expect(await t.run({ changed: true })).toBe(2);
      expect(t.out()).toBe("");
    });

    it("RF-16.S1 (cli): --base without a changes port is a clear error, never a silent pass", async () => {
      const t = setup({ rules: [forbidden()] });
      expect(await t.run({ base: "main" })).toBe(2);
    });
  });
});
