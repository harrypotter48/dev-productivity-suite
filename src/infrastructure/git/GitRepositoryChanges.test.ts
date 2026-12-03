import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join("\n") + "\n";

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-changes-")));
  git("init", "-q", "-b", "main");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("005-check-adoption", () => {
  describe("GitRepositoryChanges", () => {
    it("RF-13.H1 (git): a modified line is an added range", async () => {
      write("a.ts", lines(5));
      commit("one");
      write("a.ts", lines(5).replace("line 3", "changed 3"));
      const map = await changes.changedSince(dir);
      expect(map.get("a.ts")).toEqual({ all: false, added: [[3, 3]] });
    });

    it("RF-10.E1 (git): an untracked new file is changed entirely", async () => {
      write("a.ts", lines(2));
      commit("one");
      write("new.ts", lines(3));
      const map = await changes.changedSince(dir);
      expect(map.get("new.ts")).toEqual({ all: true, added: [] });
      expect(map.has("a.ts")).toBe(false);
    });

    it("RF-14.E1 (git): a staged new file counts with its added lines", async () => {
      write("a.ts", lines(2));
      commit("one");
      write("staged.ts", lines(4));
      git("add", "staged.ts");
      const entry = (await changes.changedSince(dir)).get("staged.ts");
      expect(entry?.all || entry?.added.some(([from, to]) => from === 1 && to === 4)).toBe(true);
    });

    // AMEND-008-A: 008 RF-10.H1 — a deleted file now appears marked as deleted, with no added lines (it still has no findings of its own).
    it("RF-14.F1 (git): a deleted file is in the result only as deleted, with no added lines", async () => {
      write("a.ts", lines(2));
      write("gone.ts", lines(2));
      commit("one");
      fs.rmSync(path.join(dir, "gone.ts"));
      const map = await changes.changedSince(dir);
      expect(map.get("gone.ts")).toEqual({ all: false, added: [], deleted: true });
    });

    it("RF-16.E1 (git): --base HEAD only counts uncommitted changes", async () => {
      write("a.ts", lines(3));
      commit("one");
      write("a.ts", lines(3) + "line 4\n");
      const map = await changes.changedSince(dir, "HEAD");
      expect(map.get("a.ts")).toEqual({ all: false, added: [[4, 4]] });
    });

    it("RF-13.H1 (merge-base): a base on another branch compares from the common ancestor", async () => {
      write("a.ts", lines(3));
      commit("base");
      git("checkout", "-q", "-b", "feature");
      write("b.ts", lines(2));
      commit("feature work");
      git("checkout", "-q", "main");
      write("main-only.ts", lines(2));
      commit("main work");
      git("checkout", "-q", "feature");
      const map = await changes.changedSince(dir, "main");
      expect([...map.keys()]).toEqual(["b.ts"]);
    });

    it("RF-16.H1 (git): a reference that does not exist rejects with the cause", async () => {
      write("a.ts", lines(1));
      commit("one");
      await expect(changes.changedSince(dir, "no-existe")).rejects.toThrow(/no-existe/);
    });

    it("RF-16.S1 (git): a reference that looks like a Git option is rejected before reaching Git", async () => {
      write("a.ts", lines(1));
      commit("one");
      await expect(changes.changedSince(dir, "--output=x")).rejects.toThrow(/referencia/i);
      expect(fs.existsSync(path.join(dir, "x"))).toBe(false);
    });

    it("RF-16.F1 (git): a directory outside Git rejects", async () => {
      const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-nogit-")));
      try {
        await expect(changes.changedSince(outside, "main")).rejects.toThrow();
      } finally {
        fs.rmSync(outside, { recursive: true, force: true });
      }
    });

    it("D4: a repository without any commit counts every file as changed", async () => {
      write("a.ts", lines(2));
      git("add", "a.ts");
      const map = await changes.changedSince(dir);
      expect(map.get("a.ts")?.all).toBe(true);
    });
  });
});
