import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GitRepositoryFiles, listArgs, rootArgs } from "./GitRepositoryFiles.js";

let dir: string;
const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
const write = (rel: string, text = "x") => {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const files = new GitRepositoryFiles();

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-git-")));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("001-devbooster-check-core", () => {
  describe("GitRepositoryFiles", () => {
    it("RF-1.E1: lists tracked and new files but not ignored ones", async () => {
      git("init", "-q");
      write(".gitignore", "ignored.txt\n");
      write("tracked.txt");
      git("add", "tracked.txt");
      write("new.txt");
      write("ignored.txt");
      const list = await files.list(dir);
      expect(list).toEqual(expect.arrayContaining(["tracked.txt", "new.txt"]));
      expect(list).not.toContain("ignored.txt");
    });

    it("RF-1.S1: a symlink pointing outside the repository is listed by name only", async () => {
      git("init", "-q");
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-outside-"));
      write("outside-target-marker.txt");
      fs.writeFileSync(path.join(outside, "secret.txt"), "s");
      fs.symlinkSync(outside, path.join(dir, "link"));
      const list = await files.list(dir);
      expect(list).toContain("link");
      expect(list.some(f => f.startsWith("link/"))).toBe(false);
      fs.rmSync(outside, { recursive: true, force: true });
    });

    it("RF-5.H1: the root is the top level of the repository from a subdirectory", async () => {
      git("init", "-q");
      fs.mkdirSync(path.join(dir, "a", "b"), { recursive: true });
      expect(await files.root(path.join(dir, "a", "b"))).toBe(dir);
    });

    it("RF-5.E1: a repository without commits lists its new files", async () => {
      git("init", "-q");
      write("first.txt");
      expect(await files.list(dir)).toContain("first.txt");
    });

    it("RF-5.F1: a directory outside any repository is rejected with a Git requirement message", async () => {
      await expect(files.root(dir)).rejects.toThrow(/Git/);
    });

    it("D2: every git invocation disables fsmonitor", () => {
      expect(rootArgs()).toEqual(expect.arrayContaining(["-c", "core.fsmonitor=false"]));
      expect(listArgs()).toEqual(expect.arrayContaining(["-c", "core.fsmonitor=false"]));
    });
  });
});
