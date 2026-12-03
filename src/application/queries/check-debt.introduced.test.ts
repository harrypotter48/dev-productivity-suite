// 008-check-debt B4 — un borrado cuenta como tocar su carpeta (RF-11, RF-12, RF-13). Los IDs RF-n.Xk son los de specs/changes/008-check-debt/spec.md.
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
const DELETED = { all: false, added: [], deleted: true } as FileChange;
const ALL: FileChange = { all: true, added: [] };

describe("008-check-debt", () => {
  describe("introduced by a deletion", () => {
    it("RF-11.H1: a folder finding is introduced when a file under it was deleted", () => {
      expect(isIntroduced(finding("src/features/a", 1, true), changes({ "src/features/a/index.ts": DELETED }))).toBe(true);
    });

    it("RF-11.E1: a folder finding elsewhere is not introduced by that deletion", () => {
      expect(isIntroduced(finding("src/features/b", 1, true), changes({ "src/features/a/index.ts": DELETED }))).toBe(false);
    });

    it("RF-11.F1: a folder finding that already existed is introduced when any file under it is deleted", () => {
      expect(isIntroduced(finding("src/features/a", 1, true), changes({ "src/features/a/other.ts": DELETED }))).toBe(true);
    });

    it("RF-12.H1: a finding with its own line in a deleted path is neither changed nor introduced", () => {
      const c = changes({ "gone.ts": DELETED });
      expect(isIntroduced(finding("gone.ts", 3), c)).toBe(false);
      expect(isChanged(finding("gone.ts", 3), c)).toBe(false);
    });

    it("RF-12.E1: a finding with its own line in a kept file is still decided by added lines", () => {
      const c = changes({ "a.ts": { all: false, added: [[5, 6]] }, "gone.ts": DELETED });
      expect(isIntroduced(finding("a.ts", 5), c)).toBe(true);
      expect(isIntroduced(finding("a.ts", 9), c)).toBe(false);
    });

    it("RF-12.F1: a file-level finding on the deleted path itself is not introduced by its own deletion", () => {
      expect(isIntroduced(finding("gone.ts", 1, true), changes({ "gone.ts": DELETED }))).toBe(false);
    });

    it("RF-13.H1: a folder with a deleted file counts as changed", () => {
      expect(isChanged(finding("src/features/a", 1, true), changes({ "src/features/a/index.ts": DELETED }))).toBe(true);
    });

    it("RF-13.E1: an ancestor folder of the deleted file counts as changed too", () => {
      expect(isChanged(finding("src/features", 1, true), changes({ "src/features/a/index.ts": DELETED }))).toBe(true);
    });

    it("RF-13.F1: without deletions the answers are the ones of before", () => {
      const c = changes({ "src/features/a/x.ts": ALL });
      expect(isChanged(finding("src/features/a", 1, true), c)).toBe(true);
      expect(isChanged(finding("src/features/b", 1, true), c)).toBe(false);
    });
  });
});
