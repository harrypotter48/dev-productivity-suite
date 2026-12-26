// 013: RF-10, RF-17, RF-21, RF-22.
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

import type { GitInitializer } from "../../domain/ports/GitInitializer.js";

// RF-22: any of these would make Git write somewhere else than the new folder.
const REDIRECTS = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_COMMON_DIR",
  "GIT_NAMESPACE",
];

const exists = (folder: string): Promise<boolean> =>
  fs.stat(folder).then(
    () => true,
    () => false
  );

export class GitProjectInitializer implements GitInitializer {
  constructor(private readonly environment: NodeJS.ProcessEnv = process.env) {}

  async isInsideRepository(target: string): Promise<boolean> {
    // 014: RF-16.H1: a folder not created yet is inside whatever holds its closest existing one.
    let folder = target;
    while (path.dirname(folder) !== folder && !(await exists(folder)))
      folder = path.dirname(folder);
    try {
      const output = await this.git(folder, [
        "rev-parse",
        "--is-inside-work-tree",
      ]);
      return output.trim() === "true";
    } catch {
      return false;
    }
  }

  async init(
    target: string,
    message: string,
    signal?: AbortSignal
  ): Promise<void> {
    await this.git(target, ["init"], signal);
    await this.git(target, ["add", "."], signal);
    await this.git(target, ["commit", "-m", message], signal);
  }

  async discard(target: string): Promise<void> {
    await fs.rm(path.join(target, ".git"), { recursive: true, force: true });
  }

  private git(
    cwd: string,
    args: string[],
    signal?: AbortSignal
  ): Promise<string> {
    const env = { ...this.environment };
    for (const name of REDIRECTS) delete env[name];
    return new Promise((resolve, reject) => {
      const child = execFile(
        "git",
        args,
        // A hook or a signing prompt must not hang a run without questions.
        { cwd, env, signal, timeout: 60_000 },
        (error, stdout, stderr) => {
          if (!error) return resolve(stdout);
          // RF-17.S1: only what Git said, never the environment.
          const cause =
            error.code === "ENOENT"
              ? "Git no está instalado o no está en el PATH"
              : error.killed
                ? `git ${args[0]} superó los 60 s`
                : stderr.trim().split("\n").slice(-5).join("\n");
          reject(new Error(cause || `git ${args[0]} falló`));
        }
      );
      child.stdin?.end();
    });
  }
}
