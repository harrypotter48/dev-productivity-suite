// 001: RF-1.E1 (tracked + new, not ignored), RF-1.S1, RF-5.F1 (no repo), INV-1, INV-3.
import { execFileSync } from "node:child_process";

import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";

// fsmonitor can run a program named in a repository's own config; never allow it (INV-3).
const BASE = ["-c", "core.fsmonitor=false"];
const MAX_BUFFER = 256 * 1024 * 1024;

export const rootArgs = (): string[] => [
  ...BASE,
  "rev-parse",
  "--show-toplevel",
];
export const listArgs = (): string[] => [
  ...BASE,
  "ls-files",
  "-z",
  "--cached",
  "--others",
  "--exclude-standard",
];

// Tracked files removed from the working tree are listed by --cached; they must not be evaluated or read.
export const deletedArgs = (): string[] => [
  ...BASE,
  "ls-files",
  "-z",
  "--deleted",
];

function git(args: string[], cwd: string): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: MAX_BUFFER,
  });
}

export class GitRepositoryFiles implements RepositoryFiles {
  async root(cwd: string): Promise<string> {
    try {
      return git(rootArgs(), cwd).replace(/\r?\n$/, "");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new Error(
          "check requiere Git, pero el comando git no está disponible"
        );
      }
      throw new Error(
        "check requiere un repo Git: el directorio actual no pertenece a ninguno"
      );
    }
  }

  async list(root: string): Promise<string[]> {
    try {
      const deleted = new Set(git(deletedArgs(), root).split("\0"));
      // INV-5: a tracked file deleted from the working tree is not evaluated, so it cannot fail later as unreadable.
      return [
        ...new Set(
          git(listArgs(), root)
            .split("\0")
            // INV-5: skip nested-repo directories and deleted files.
            .filter(
              entry => entry && !entry.endsWith("/") && !deleted.has(entry)
            )
        ),
      ];
    } catch (error) {
      const stderr = (error as { stderr?: string }).stderr?.toString().trim();
      throw new Error(
        stderr || (error instanceof Error ? error.message : String(error))
      );
    }
  }
}
