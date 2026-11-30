import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { registerCheckCommand } from "./cli/commands/check/check.js";
import { PicomatchMatcher } from "./check/PicomatchMatcher.js";
import { loadCheckConfig } from "./config/CheckConfigLoader.js";
import { GitRepositoryFiles } from "./git/GitRepositoryFiles.js";

describe("001-devbooster-check-core", () => {
  describe("AMEND-001-B hardening", () => {
    it("RF-11.F1 (EPIPE): a closed pipe on stdout is ignored and other stdout errors still throw", async () => {
      const realWrite = process.stdout.write;
      const before = process.stdout.listeners("error");
      process.stdout.write = (() => true) as typeof process.stdout.write;
      const program = new Command().exitOverride();
      registerCheckCommand(program, {
        files: { root: async () => "/repo", list: async () => [] },
        matcher: new PicomatchMatcher(),
        loadConfig: async () => ({
          config: { schema: 1, rules: [{ id: "r", type: "file-naming", severity: "blocker", include: ["**"], exclude: [], patterns: ["*"] }] },
        }),
      });
      await program.parseAsync(["check"], { from: "user" });
      process.stdout.write = realWrite;
      const added = process.stdout.listeners("error").filter(listener => !before.includes(listener)) as Array<(e: Error) => void>;
      try {
        expect(added).toHaveLength(1);
        expect(() => added[0](Object.assign(new Error("closed"), { code: "EPIPE" }))).not.toThrow();
        expect(() => added[0](Object.assign(new Error("other"), { code: "EIO" }))).toThrow("other");
      } finally {
        for (const listener of added) process.stdout.off("error", listener);
        process.exitCode = undefined;
      }
    });

    it("RF-7.F1 (uncompilable): a pattern picomatch cannot compile is a config error with its path", async () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-check-"));
      try {
        fs.mkdirSync(path.join(root, ".devbooster"));
        fs.writeFileSync(path.join(root, ".devbooster", "config.yaml"), `schema: 1
rules:
  - id: x
    type: file-naming
    include: ["src/**"]
    exclude: ["${"a".repeat(70000)}"]
    patterns: ["*.ts"]
`);
        const errors = (await loadCheckConfig(root, root)).errors ?? [];
        expect(errors.join("\n")).toContain("rules[0].exclude[0]");
        expect(errors.join("\n")).toContain("no compilable");
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });

    it("RF-1.E1 (nested repo): a nested untracked repository is not listed as a file", async () => {
      const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-git-")));
      try {
        execFileSync("git", ["init", "-q"], { cwd: dir });
        fs.mkdirSync(path.join(dir, "nested"));
        execFileSync("git", ["init", "-q"], { cwd: path.join(dir, "nested") });
        fs.writeFileSync(path.join(dir, "nested", "a.txt"), "x");
        fs.writeFileSync(path.join(dir, "top.txt"), "x");
        const list = await new GitRepositoryFiles().list(dir);
        expect(list).toContain("top.txt");
        expect(list.some(entry => entry.endsWith("/"))).toBe(false);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  });
});
