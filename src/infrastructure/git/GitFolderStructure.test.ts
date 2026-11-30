import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evaluateFolderStructure } from "../../domain/rules/folder-structure.js";
import { PicomatchMatcher } from "../check/PicomatchMatcher.js";
import { GitRepositoryFiles } from "./GitRepositoryFiles.js";

describe("002-check-structure-rules", () => {
  describe("002 folder-structure with Git", () => {
    it("RF-6.F1: a folder ignored by .gitignore is neither evaluated nor reported", async () => {
      const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-fs-")));
      try {
        execFileSync("git", ["init", "-q"], { cwd: dir });
        fs.writeFileSync(path.join(dir, ".gitignore"), "src/features/ignored/\n");
        fs.mkdirSync(path.join(dir, "src", "features", "ignored"), { recursive: true });
        fs.writeFileSync(path.join(dir, "src", "features", "ignored", "x.ts"), "x");
        const files = await new GitRepositoryFiles().list(dir);
        const findings = evaluateFolderStructure(
          { id: "r", type: "folder-structure", severity: "blocker", exclude: [], folders: ["src/features/*"], require: ["index.ts"] },
          files,
          new PicomatchMatcher()
        );
        expect(findings).toEqual([]);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  });
});
