// 005: RF-10.E1, RF-13.H1, RF-14.E1, RF-14.F1 (changed files and added lines), RF-16.H1, RF-16.E1, RF-16.S1 (references), D4 (no HEAD), INV-1, INV-3.
import { execFileSync } from "node:child_process";
import type {
  FileChange,
  RepositoryChanges,
} from "../../domain/ports/RepositoryChanges.js";

// fsmonitor can run a program named in a repository's own config; never allow it (INV-3).
const BASE = ["-c", "core.fsmonitor=false", "-c", "core.quotepath=false"];
const MAX_BUFFER = 256 * 1024 * 1024;

function git(args: string[], cwd: string): string {
  return execFileSync("git", [...BASE, ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: MAX_BUFFER,
  });
}

function tryGit(args: string[], cwd: string): string | undefined {
  try {
    return git(args, cwd).trim();
  } catch {
    return undefined;
  }
}

const names = (output: string): string[] => output.split("\0").filter(Boolean);

function parsePatch(patch: string): Map<string, Array<[number, number]>> {
  const result = new Map<string, Array<[number, number]>>();
  let current: Array<[number, number]> | undefined;
  for (const line of patch.split("\n")) {
    if (line.startsWith("+++ ")) {
      const path = line.slice(4).replace(/\t.*$/, "");
      if (path === "/dev/null") {
        current = undefined;
      } else {
        current = [];
        result.set(path.replace(/^b\//, ""), current);
      }
    } else if (current && line.startsWith("@@")) {
      const match = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
      if (!match) continue;
      const start = Number(match[1]);
      const count = match[2] === undefined ? 1 : Number(match[2]);
      if (count > 0) current.push([start, start + count - 1]);
    }
  }
  return result;
}

export class GitRepositoryChanges implements RepositoryChanges {
  async changedSince(
    root: string,
    ref?: string
  ): Promise<Map<string, FileChange>> {
    const target = ref ?? "HEAD";
    if (target === "" || target.startsWith("-") || target.includes("\0")) {
      throw new Error(
        `La referencia ${JSON.stringify(target)} no es válida (no puede estar vacía ni empezar por -)`
      );
    }
    if (tryGit(["rev-parse", "--is-inside-work-tree"], root) !== "true") {
      throw new Error(
        "check requiere un repo Git: el directorio actual no pertenece a ninguno"
      );
    }
    const hasHead =
      tryGit(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], root) !==
      undefined;
    const result = new Map<string, FileChange>();
    const untracked = () => {
      for (const file of names(
        git(["ls-files", "-z", "--others", "--exclude-standard"], root)
      )) {
        result.set(file, { all: true, added: [] });
      }
    };

    if (!hasHead) {
      // D4: a repository without commits has nothing to compare with, so every file counts as changed.
      if (ref !== undefined && ref !== "HEAD")
        throw new Error(`La referencia ${ref} no existe`);
      for (const file of names(
        git(
          ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
          root
        )
      )) {
        result.set(file, { all: true, added: [] });
      }
      return result;
    }
    if (
      tryGit(
        ["rev-parse", "--verify", "--quiet", `${target}^{commit}`],
        root
      ) === undefined
    ) {
      throw new Error(`La referencia ${target} no existe`);
    }
    const base = tryGit(["merge-base", target, "HEAD"], root);
    if (!base)
      throw new Error(
        `No se pudo calcular el ancestro común de ${target} y HEAD`
      );

    let changed: string[];
    let patch: string;
    try {
      changed = names(
        git(
          [
            "diff",
            "--name-only",
            "-z",
            "--no-renames",
            "--no-ext-diff",
            "--diff-filter=d",
            base,
            "--",
          ],
          root
        )
      );
      patch = git(
        [
          "diff",
          "-U0",
          "--no-renames",
          "--no-color",
          "--no-ext-diff",
          base,
          "--",
        ],
        root
      );
    } catch (error) {
      const stderr = (error as { stderr?: string }).stderr?.toString().trim();
      throw new Error(
        stderr || (error instanceof Error ? error.message : String(error))
      );
    }
    const ranges = parsePatch(patch);
    for (const file of changed) {
      // D7: a file whose patch header cannot be read counts as changed entirely (conservative).
      const added = ranges.get(file);
      result.set(
        file,
        added ? { all: false, added } : { all: true, added: [] }
      );
    }
    untracked();
    return result;
  }
}
