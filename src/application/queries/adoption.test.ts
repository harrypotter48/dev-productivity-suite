import type { Rule } from "../../domain/entities/CheckConfig.js";
import type { Finding } from "../../domain/entities/Finding.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { applyAdoption } from "./adoption.js";

const matcher = new PicomatchMatcher();
const rule = (over: Record<string, unknown> = {}): Rule =>
  ({ id: "r", type: "file-naming", severity: "blocker", exclude: [], include: ["**"], patterns: ["*.ts"], ...over }) as Rule;
const finding = (file: string, over: Partial<Finding> = {}): Finding => ({
  rule: "r",
  severity: "blocker",
  file,
  line: 1,
  message: "m",
  hint: "h",
  ...over,
});
const TODAY = "2026-11-30";
const run = (rules: readonly Rule[], findings: readonly Finding[], today = TODAY) => applyAdoption(rules, findings, matcher, today);

describe("005-check-adoption", () => {
  describe("applyAdoption", () => {
    it("RF-3.H1: a downgraded rule emits a downgrade notice with both severities and the reason", () => {
      const { notices } = run([rule({ severity: "warn", reason: "migración" })], [finding("a.ts", { severity: "warn" })]);
      expect(notices).toEqual([expect.objectContaining({ kind: "downgrade", rule: "r", from: "blocker", to: "warn", reason: "migración" })]);
    });

    it("RF-3.E1: running twice gives the same notice", () => {
      const args = [[rule({ severity: "warn", reason: "x" })], [finding("a.ts", { severity: "warn" })]] as const;
      expect(run(...args).notices).toEqual(run(...args).notices);
    });

    it("RF-3.F1: a downgrade to info carries until", () => {
      const { notices } = run([rule({ severity: "info", reason: "x", until: "2027-01-01" })], [finding("a.ts", { severity: "info" })]);
      expect(notices[0]).toMatchObject({ kind: "downgrade", to: "info", until: "2027-01-01" });
    });

    it("RF-4.H1: an until before today keeps the downgrade and adds an expired notice", () => {
      const { notices } = run([rule({ severity: "warn", reason: "x", until: "2026-01-01" })], [finding("a.ts", { severity: "warn" })]);
      expect(notices.map(n => n.kind)).toEqual(["downgrade", "expired"]);
    });

    it("RF-4.E1: an until equal to today is not expired", () => {
      const { notices } = run([rule({ severity: "warn", reason: "x", until: TODAY })], [finding("a.ts", { severity: "warn" })]);
      expect(notices.map(n => n.kind)).toEqual(["downgrade"]);
    });

    it("RF-5.H1: a downgraded rule without findings is ready to raise", () => {
      const { notices } = run([rule({ severity: "warn", reason: "x" })], []);
      expect(notices.map(n => n.kind)).toEqual(["downgrade", "ready-to-raise"]);
    });

    it("RF-5.E1: findings that an ignore hides still leave the rule ready to raise", () => {
      const r = rule({ severity: "warn", reason: "x", ignore: [{ files: ["src/**"], reason: "legado" }] });
      const { notices, visible } = run([r], [finding("src/a.ts", { severity: "warn" })]);
      expect(visible).toEqual([]);
      expect(notices.map(n => n.kind)).toContain("ready-to-raise");
    });

    it("RF-5.F1: a downgraded rule with findings is not ready to raise", () => {
      const { notices } = run([rule({ severity: "warn", reason: "x" })], [finding("a.ts", { severity: "warn" })]);
      expect(notices.map(n => n.kind)).not.toContain("ready-to-raise");
    });

    it("RF-6.H1: an ignore hides the findings of the rule in its files", () => {
      const r = rule({ ignore: [{ files: ["src/legacy/**"], reason: "migración" }] });
      const { visible } = run([r], [finding("src/legacy/a.ts")]);
      expect(visible).toEqual([]);
    });

    it("RF-6.E1: a finding of the same rule outside the ignored files stays", () => {
      const r = rule({ ignore: [{ files: ["src/legacy/**"], reason: "migración" }] });
      const { visible } = run([r], [finding("src/legacy/a.ts"), finding("src/new/b.ts")]);
      expect(visible.map(f => f.file)).toEqual(["src/new/b.ts"]);
    });

    it("RF-6.F1: an ignore of another rule does not hide this rule's findings", () => {
      const rules = [rule({ id: "r" }), rule({ id: "other", ignore: [{ files: ["**"], reason: "x" }] })];
      const { visible } = run(rules, [finding("a.ts", { rule: "r" })]);
      expect(visible).toHaveLength(1);
    });

    it("RF-6.S1: an ignore of everything hides all findings but is never silent", () => {
      const r = rule({ ignore: [{ files: ["**"], reason: "todo" }] });
      const { visible, notices } = run([r], [finding("a.ts"), finding("b.ts")]);
      expect(visible).toEqual([]);
      expect(notices).toEqual([expect.objectContaining({ kind: "ignore", count: 2, reason: "todo" })]);
    });

    it("RF-7.H1: a used ignore reports how many findings it hid and why", () => {
      const r = rule({ ignore: [{ files: ["src/**"], reason: "legado" }] });
      const { notices } = run([r], [finding("src/a.ts"), finding("src/b.ts"), finding("src/c.ts")]);
      expect(notices).toEqual([expect.objectContaining({ kind: "ignore", count: 3, reason: "legado" })]);
    });

    it("RF-7.E1: an ignore that hides nothing is reported as unused", () => {
      const r = rule({ ignore: [{ files: ["src/**"], reason: "legado" }] });
      const { notices } = run([r], [finding("other/a.ts")]);
      expect(notices).toEqual([expect.objectContaining({ kind: "ignore-unused", reason: "legado" })]);
    });

    it("RF-7.F1: one used and one unused ignore give one notice each", () => {
      const r = rule({
        ignore: [
          { files: ["src/**"], reason: "usado" },
          { files: ["docs/**"], reason: "sin uso" },
        ],
      });
      const { notices } = run([r], [finding("src/a.ts")]);
      expect(notices.map(n => n.kind)).toEqual(["ignore", "ignore-unused"]);
    });

    it("RF-9.H1 (order): notices follow the config order of the rules and then the kind", () => {
      const rules = [
        rule({ id: "first", severity: "warn", reason: "x", ignore: [{ files: ["z/**"], reason: "y" }] }),
        rule({ id: "second", severity: "info", reason: "x" }),
      ];
      const { notices } = run(rules, []);
      expect(notices.map(n => `${n.rule}:${n.kind}`)).toEqual([
        "first:downgrade",
        "first:ready-to-raise",
        "first:ignore-unused",
        "second:downgrade",
        "second:ready-to-raise",
      ]);
    });
  });
});
