import type { CheckConfig, ForbiddenCodeRule } from "../../domain/entities/CheckConfig.js";
import type { AnalysisResult, CodeFacts } from "../../domain/ports/CodeAnalyzer.js";
import type { FileChange } from "../../domain/ports/RepositoryChanges.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { runCheck } from "./run-check.js";

const empty: CodeFacts = { directives: [], calls: [], news: [], members: [], exports: [], imports: [] };
const withCall = (line: number): string => JSON.stringify({ ...empty, calls: [{ name: "eval", line }] });

function ports(texts: Record<string, string>) {
  return {
    files: { root: async () => "/repo", list: async () => Object.keys(texts) } as RepositoryFiles,
    matcher: new PicomatchMatcher(),
    reader: { read: async (_root: string, file: string) => texts[file] },
    analyzer: { analyze: async (_f: string, text: string): Promise<AnalysisResult> => ({ facts: JSON.parse(text) as CodeFacts }) },
  };
}
const rule = (over: Record<string, unknown> = {}): ForbiddenCodeRule =>
  ({ id: "no-eval", type: "forbidden-code", severity: "blocker", exclude: [], include: ["src/**"], forbid: { call: ["eval"] }, ...over }) as ForbiddenCodeRule;
const run = (texts: Record<string, string>, rules: CheckConfig["rules"], options: Parameters<typeof runCheck>[3] = {}) =>
  runCheck(ports(texts), { schema: 1, rules }, "/repo", { today: "2026-11-30", ...options });
const map = (entries: Record<string, FileChange>) => new Map(Object.entries(entries));
const ALL: FileChange = { all: true, added: [] };

describe("005-check-adoption", () => {
  describe("runCheck with adoption", () => {
    it("RF-17.H1 (core): without options the result has no introduced fields and an empty notice list", async () => {
      const r = await run({ "src/a.ts": withCall(3) }, [rule()]);
      expect(r.notices).toEqual([]);
      expect(r.introducedSummary).toBeUndefined();
      expect(Object.keys(r.findings[0])).toEqual(["rule", "severity", "file", "line", "message", "hint"]);
    });

    it("RF-3.H1 (core): a downgraded rule runs with the lower severity and emits its notice", async () => {
      const r = await run({ "src/a.ts": withCall(3) }, [rule({ severity: "warn", reason: "migración" })]);
      expect(r.findings[0].severity).toBe("warn");
      expect(r.notices.map(n => n.kind)).toEqual(["downgrade"]);
      expect(r.exitCode).toBe(0);
    });

    it("RF-4.F1: an expired notice alone does not change the exit; a real blocker does", async () => {
      const expired = rule({ id: "old", severity: "warn", reason: "x", until: "2026-01-01" });
      const alone = await run({ "src/a.ts": withCall(3) }, [expired]);
      expect(alone.notices.map(n => n.kind)).toContain("expired");
      expect(alone.exitCode).toBe(0);
      const withBlocker = await run({ "src/a.ts": withCall(3) }, [expired, rule({ id: "real" })]);
      expect(withBlocker.exitCode).toBe(1);
    });

    it("RF-11.H1: a downgraded rule with findings only in unchanged files is not ready to raise", async () => {
      const r = await run({ "src/a.ts": withCall(3), "src/b.ts": withCall(1) }, [rule({ severity: "warn", reason: "x" })], {
        changes: map({ "src/b.ts": ALL }),
        onlyChanged: true,
      });
      expect(r.findings.map(f => f.file)).toEqual(["src/b.ts"]);
      expect(r.notices.map(n => n.kind)).not.toContain("ready-to-raise");
    });

    it("RF-11.E1: a downgraded rule without any finding is ready to raise even with --changed", async () => {
      const r = await run({ "src/a.ts": JSON.stringify(empty) }, [rule({ severity: "warn", reason: "x" })], { changes: map({}), onlyChanged: true });
      expect(r.notices.map(n => n.kind)).toContain("ready-to-raise");
    });

    it("RF-11.F1: an ignore counts every hidden finding, also those in unchanged files", async () => {
      const r = await run({ "src/a.ts": withCall(1), "src/b.ts": withCall(1) }, [rule({ ignore: [{ files: ["src/**"], reason: "legado" }] })], {
        changes: map({ "src/b.ts": ALL }),
        onlyChanged: true,
      });
      expect(r.notices).toEqual([expect.objectContaining({ kind: "ignore", count: 2 })]);
    });

    it("RF-10.F1 (core): with no changes --changed reports nothing and exits 0", async () => {
      const r = await run({ "src/a.ts": withCall(1) }, [rule()], { changes: map({}), onlyChanged: true });
      expect(r).toMatchObject({ findings: [], exitCode: 0 });
    });

    it("RF-12.H1 (core): with --base each finding says whether it was introduced", async () => {
      const r = await run({ "src/a.ts": withCall(3) }, [rule()], { changes: map({ "src/a.ts": { all: false, added: [[3, 3]] } }), introduce: true });
      expect(r.findings[0].introduced).toBe(true);
    });

    it("RF-12.F1 (core): without --base no finding carries introduced", async () => {
      const r = await run({ "src/a.ts": withCall(3) }, [rule()], { changes: map({ "src/a.ts": ALL }), onlyChanged: true });
      expect(r.findings[0]).not.toHaveProperty("introduced");
    });

    it("RF-15.H1: an introduced blocker gives exit 1 and the pre-existing one is still reported", async () => {
      const r = await run({ "src/new.ts": withCall(1), "src/old.ts": withCall(1) }, [rule()], { changes: map({ "src/new.ts": ALL }), introduce: true });
      expect(r.exitCode).toBe(1);
      expect(r.findings.map(f => [f.file, f.introduced])).toEqual([["src/new.ts", true], ["src/old.ts", false]]);
      expect(r.introducedSummary).toEqual({
        introduced: { blocker: 1, warn: 0, info: 0 },
        preexisting: { blocker: 1, warn: 0, info: 0 },
      });
    });

    it("RF-15.E1: only pre-existing blockers give exit 0 and are listed", async () => {
      const r = await run({ "src/old.ts": withCall(1) }, [rule()], { changes: map({}), introduce: true });
      expect(r.exitCode).toBe(0);
      expect(r.findings).toHaveLength(1);
      expect(r.summary.blocker).toBe(1);
    });

    it("RF-15.F1: an introduced warn and a pre-existing blocker give exit 0", async () => {
      const rules = [rule({ id: "warned", severity: "warn", reason: "x", include: ["src/new.ts"] }), rule({ id: "hard", include: ["src/old.ts"] })];
      const r = await run({ "src/new.ts": withCall(1), "src/old.ts": withCall(1) }, rules, { changes: map({ "src/new.ts": ALL }), introduce: true });
      expect(r.exitCode).toBe(0);
    });

    it("RF-14.F1 (core): a finding in a file that is not in the change set is not introduced", async () => {
      const r = await run({ "src/a.ts": withCall(1) }, [rule()], { changes: map({ "src/other.ts": ALL }), introduce: true });
      expect(r.findings[0].introduced).toBe(false);
    });
  });
});
