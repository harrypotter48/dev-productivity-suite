import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyAdoption } from "../application/queries/adoption.js";
import type { Finding } from "../domain/entities/Finding.js";
import type { Rule } from "../domain/entities/CheckConfig.js";
import { PicomatchMatcher } from "./check/PicomatchMatcher.js";
import { loadCheckConfig } from "./config/CheckConfigLoader.js";
import { GitRepositoryChanges } from "./git/GitRepositoryChanges.js";

let dir: string;
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: dir, stdio: "pipe" });
const write = (rel: string, text: string) => {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const commit = () => {
  git("add", "-A");
  git("commit", "-q", "-m", "c");
};
const changes = new GitRepositoryChanges();

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-adoption-")));
  git("init", "-q", "-b", "main");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("005-check-adoption", () => {
  describe("AMEND-005-A adoption review hardening", () => {
    it("RF-6.S1 (reserved id): a rule id parse-error is a config error", async () => {
      write(".devbooster/config.yaml", 'schema: 1\nrules:\n  - id: parse-error\n    type: file-naming\n    include: ["src/**"]\n    patterns: ["*.ts"]\n');
      const result = await loadCheckConfig(dir, dir);
      expect((result.errors ?? []).join("\n")).toContain("rules[0].id");
    });

    it("RF-5.F1 (incomplete run): a parse-error anywhere stops the ready-to-raise notice", () => {
      const rule = { id: "r", type: "file-naming", severity: "warn", reason: "x", exclude: [], include: ["**"], patterns: ["*.ts"] } as Rule;
      const parseError: Finding = { rule: "parse-error", severity: "blocker", file: "src/bad.ts", line: 1, message: "m", hint: "h" };
      const { notices } = applyAdoption([rule], [parseError], new PicomatchMatcher(), "2026-11-30");
      expect(notices.map(n => n.kind)).not.toContain("ready-to-raise");
    });

    it("RF-13.F1 (mode only): a change of permissions alone touches no line", async () => {
      write("src/a.ts", "console.log(1);\n");
      commit();
      fs.chmodSync(path.join(dir, "src/a.ts"), 0o755);
      expect((await changes.changedSince(dir, "HEAD")).has("src/a.ts")).toBe(false);
    });

    it("RF-13.H1 (quoted name): a file name with a double quote keeps its added lines", async () => {
      write('src/q"uote.ts', "line 1\n");
      commit();
      write('src/q"uote.ts', "line 1\nline 2\n");
      expect((await changes.changedSince(dir, "HEAD")).get('src/q"uote.ts')).toEqual({ all: false, added: [[2, 2]] });
    });

    it("RF-13.H1 (plus plus): a line of code starting with '++ ' is not mistaken for a file header", async () => {
      write("src/b.ts", "a\n");
      write("src/c.ts", "a\n");
      commit();
      write("src/b.ts", "a\n++ not a header\nb\n");
      write("src/c.ts", "a\nnew\n");
      const map = await changes.changedSince(dir, "HEAD");
      expect(map.get("src/b.ts")).toEqual({ all: false, added: [[2, 3]] });
      expect(map.get("src/c.ts")).toEqual({ all: false, added: [[2, 2]] });
    });

    it("RF-13.H1 (noprefix): a user diff.noprefix setting does not shift the paths", async () => {
      write("b/src/c.ts", "a\n");
      commit();
      git("config", "diff.noprefix", "true");
      write("b/src/c.ts", "a\nb\n");
      expect((await changes.changedSince(dir, "HEAD")).get("b/src/c.ts")).toEqual({ all: false, added: [[2, 2]] });
    });

    it("RF-16.S1 (textconv): a configured text converter is never executed", async () => {
      const marker = path.join(dir, "marker");
      write("conv.sh", `#!/bin/sh\ntouch ${marker}\ncat "$1"\n`);
      fs.chmodSync(path.join(dir, "conv.sh"), 0o755);
      write(".gitattributes", "*.ts diff=up\n");
      git("config", "diff.up.textconv", path.join(dir, "conv.sh"));
      write("src/a.ts", "x\n");
      commit();
      write("src/a.ts", "x\ny\n");
      await changes.changedSince(dir, "HEAD");
      expect(fs.existsSync(marker)).toBe(false);
    });
  });
});
