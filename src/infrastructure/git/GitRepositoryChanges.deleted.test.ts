// 008-check-debt B4 — rutas borradas en el puerto de cambios (RF-10). Los IDs RF-n.Xk son los de specs/changes/008-check-debt/spec.md.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FileChange } from "../../domain/ports/RepositoryChanges.js";
import { GitRepositoryChanges } from "./GitRepositoryChanges.js";

let dir: string;
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: dir, stdio: "pipe" });
const write = (rel: string, text: string) => {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const commit = (message: string) => {
  git("add", "-A");
  git("commit", "-q", "-m", message);
};
const changes = new GitRepositoryChanges();
const del = (c?: unknown): boolean | undefined => (c as { deleted?: boolean } | undefined)?.deleted;
const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join("\n") + "\n";

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-deleted-")));
  git("init", "-q", "-b", "main");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("008-check-debt", () => {
  describe("GitRepositoryChanges deleted paths", () => {
    it("RF-10.H1: a deleted file is in the result marked deleted, with no added lines", async () => {
      write("a.ts", lines(2));
      write("gone.ts", lines(2));
      commit("one");
      fs.rmSync(path.join(dir, "gone.ts"));
      const map = await changes.changedSince(dir);
      expect(map.get("gone.ts")).toEqual({ all: false, added: [], deleted: true } as FileChange);
    });

    it("RF-10.E1: a renamed file is the old path deleted and the new path changed", async () => {
      write("old.ts", lines(3));
      commit("one");
      git("mv", "old.ts", "new.ts");
      const map = await changes.changedSince(dir);
      expect(del(map.get("old.ts"))).toBe(true);
      expect(map.has("new.ts")).toBe(true);
      expect(del(map.get("new.ts"))).toBeUndefined();
    });

    it("RF-10.F1: without deletions the result is the one of before", async () => {
      write("a.ts", lines(5));
      commit("one");
      write("a.ts", lines(5).replace("line 3", "changed 3"));
      write("new.ts", lines(2));
      const map = await changes.changedSince(dir);
      expect(map.get("a.ts")).toEqual({ all: false, added: [[3, 3]] });
      expect(map.get("new.ts")).toEqual({ all: true, added: [] });
      expect([...map.values()].some(c => del(c))).toBe(false);
    });

    it("RF-10.S1: a deleted path with a newline and spaces is kept as data", async () => {
      const weird = "we ird\nname.ts";
      write("a.ts", lines(1));
      write(weird, lines(1));
      commit("one");
      fs.rmSync(path.join(dir, weird));
      const map = await changes.changedSince(dir);
      expect(del(map.get(weird))).toBe(true);
    });
  });
});
