import type { Finding } from "../../domain/entities/Finding.js";
import type { FileChange } from "../../domain/ports/RepositoryChanges.js";
import { markFileLevel } from "../../domain/rules/finding.js";
import { isChanged, isIntroduced } from "./introduced.js";

const finding = (file: string, line: number, fileLevel = false): Finding => {
  const f: Finding = { rule: "r", severity: "blocker", file, line, message: "m", hint: "h" };
  if (fileLevel) markFileLevel(f);
  return f;
};
const changes = (entries: Record<string, FileChange>) => new Map(Object.entries(entries));
const lines = (...added: Array<[number, number]>): FileChange => ({ all: false, added });
const ALL: FileChange = { all: true, added: [] };

describe("005-check-adoption", () => {
  describe("introduced and changed", () => {
    it("RF-13.H1: a finding on an added line is introduced", () => {
      expect(isIntroduced(finding("a.ts", 5), changes({ "a.ts": lines([5, 5]) }))).toBe(true);
    });

    it("RF-13.E1: a folder finding is introduced when a file under it changed", () => {
      expect(isIntroduced(finding("src/features/a", 1, true), changes({ "src/features/a/index.ts": ALL }))).toBe(true);
    });

    it("RF-13.F1: a finding on a line that did not change, in a modified file, is not introduced", () => {
      expect(isIntroduced(finding("a.ts", 5), changes({ "a.ts": lines([1, 2]) }))).toBe(false);
    });

    it("RF-13.F1 (file-level): a file-level finding in a modified file is introduced", () => {
      expect(isIntroduced(finding("a.ts", 1, true), changes({ "a.ts": lines([9, 9]) }))).toBe(true);
    });

    it("RF-13.F1 (unchanged): a finding in a file without changes is not introduced", () => {
      expect(isIntroduced(finding("b.ts", 1, true), changes({ "a.ts": ALL }))).toBe(false);
    });

    it("RF-14.H1: every line of a new file is introduced", () => {
      expect(isIntroduced(finding("new.ts", 40), changes({ "new.ts": ALL }))).toBe(true);
    });

    it("RF-14.E1: a staged new file arrives as added lines and is introduced", () => {
      expect(isIntroduced(finding("new.ts", 3), changes({ "new.ts": lines([1, 10]) }))).toBe(true);
    });

    it("RF-14.F1: a deleted file has no change entry and its findings, if any, are not introduced", () => {
      expect(isIntroduced(finding("gone.ts", 1), changes({}))).toBe(false);
    });

    it("RF-10.H1: only findings of changed files are changed", () => {
      const c = changes({ "a.ts": ALL });
      expect(isChanged(finding("a.ts", 1), c)).toBe(true);
      expect(isChanged(finding("b.ts", 1), c)).toBe(false);
    });

    it("RF-10.E1: a new file and a folder with a changed file are changed", () => {
      const c = changes({ "src/features/a/x.ts": ALL, "new.ts": ALL });
      expect(isChanged(finding("new.ts", 1), c)).toBe(true);
      expect(isChanged(finding("src/features/a", 1, true), c)).toBe(true);
      expect(isChanged(finding("src/features/b", 1, true), c)).toBe(false);
    });

    it("RF-10.F1: without changes nothing is changed", () => {
      expect(isChanged(finding("a.ts", 1), changes({}))).toBe(false);
    });
  });
});
