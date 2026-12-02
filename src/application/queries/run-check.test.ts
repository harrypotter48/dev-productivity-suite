import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import type { CheckConfig, FileNamingRule } from "../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { runCheck } from "./run-check.js";

const matcher = new PicomatchMatcher();
const files = (list: string[]): RepositoryFiles => ({ root: async () => "/repo", list: async () => list });
const rule = (over: Partial<FileNamingRule> = {}): FileNamingRule => ({
  id: "hooks-naming",
  type: "file-naming",
  severity: "blocker",
  include: ["src/hooks/**"],
  exclude: [],
  patterns: ["*.hook.ts"],
  ...over,
});
const config = (...rules: FileNamingRule[]): CheckConfig => ({ schema: 1, rules });
const run = (list: string[], cfg: CheckConfig) => runCheck({ files: files(list), matcher }, cfg, "/repo");

describe("001-devbooster-check-core", () => {
  describe("run-check", () => {
    it("RF-1.H1: evaluates the files the repository reports", async () => {
      const result = await run(["src/hooks/bad.ts"], config(rule()));
      expect(result.findings.map(f => f.file)).toEqual(["src/hooks/bad.ts"]);
    });

    it("RF-1.E2: no evaluable files gives exit 0 and a zero summary", async () => {
      const result = await run([], config(rule()));
      expect(result).toMatchObject({ findings: [], exitCode: 0, summary: { blocker: 0, warn: 0, info: 0 } });
    });

    it("RF-8.H1: each finding carries the id of its rule", async () => {
      const result = await run(["src/hooks/a.ts", "src/ui/b.ts"], config(rule(), rule({ id: "ui-naming", include: ["src/ui/**"], patterns: ["*.view.ts"] })));
      expect(result.findings.map(f => f.rule)).toEqual(["hooks-naming", "ui-naming"]);
    });

    it("RF-8.E1: ids that differ only in case run as distinct rules", async () => {
      const result = await run(["src/hooks/a.ts"], config(rule({ id: "Naming" }), rule({ id: "naming" })));
      expect(result.findings.map(f => f.rule)).toEqual(["Naming", "naming"]);
    });

    it("RF-9.H1: findings take the severity of their rule", async () => {
      const result = await run(["src/hooks/a.ts"], config(rule({ severity: "warn" })));
      expect(result.findings[0].severity).toBe("warn");
      expect(result.summary).toEqual({ blocker: 0, warn: 1, info: 0 });
    });

    it("RF-10.H1: one blocker finding gives exit 1", async () => {
      expect((await run(["src/hooks/a.ts"], config(rule()))).exitCode).toBe(1);
    });

    it("RF-10.E1: a blocker among many warnings still gives exit 1", async () => {
      const many = Array.from({ length: 200 }, (_, i) => `src/hooks/w${i}.ts`);
      const result = await run([...many, "src/ui/b.ts"], config(rule({ severity: "warn" }), rule({ id: "ui", include: ["src/ui/**"], patterns: ["*.view.ts"] })));
      expect(result.summary.warn).toBe(200);
      expect(result.exitCode).toBe(1);
    });

    it("RF-11.H1: no findings gives exit 0", async () => {
      expect((await run(["src/hooks/a.hook.ts"], config(rule()))).exitCode).toBe(0);
    });

    it("RF-11.E1: only warn and info findings give exit 0", async () => {
      const result = await run(["src/hooks/a.ts", "src/ui/b.ts"], config(rule({ severity: "warn" }), rule({ id: "ui", severity: "info", include: ["src/ui/**"], patterns: ["*.view.ts"] })));
      expect(result.summary).toEqual({ blocker: 0, warn: 1, info: 1 });
      expect(result.exitCode).toBe(0);
    });

    it("RF-14.H1: findings are ordered by file", async () => {
      const result = await run(["src/hooks/b.ts", "src/hooks/a.ts"], config(rule()));
      expect(result.findings.map(f => f.file)).toEqual(["src/hooks/a.ts", "src/hooks/b.ts"]);
    });

    it("RF-14.E1: two rules failing on one file are ordered by rule id with line 1", async () => {
      const result = await run(["src/hooks/a.ts"], config(rule({ id: "z-rule" }), rule({ id: "a-rule" })));
      expect(result.findings.map(f => [f.rule, f.line])).toEqual([["a-rule", 1], ["z-rule", 1]]);
    });

    it("RF-14.F1: two runs without changes produce identical output", async () => {
      const list = ["src/hooks/b.ts", "src/hooks/a.ts"];
      expect(JSON.stringify(await run(list, config(rule())))).toBe(JSON.stringify(await run(list, config(rule()))));
    });
  });
});
