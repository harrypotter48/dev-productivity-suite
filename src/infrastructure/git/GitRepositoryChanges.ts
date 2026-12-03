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

interface RawEntry {
  status: string;
  /** Same content before and after (a mode-only change). */
  sameContent: boolean;
  path: string;
}

/** `git diff --raw -z`: exact paths, no quoting, one entry per changed file in path order. */
function parseRaw(output: string): RawEntry[] {
  const tokens = output.split("\0");
  const entries: RawEntry[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    if (!tokens[i].startsWith(":")) continue;
    const parts = tokens[i].slice(1).split(" ");
    entries.push({
      status: parts[4]?.[0] ?? "M",
      sameContent: parts[2] === parts[3],
      path: tokens[i + 1],
    });
    i += 1;
  }
  return entries;
}

interface PatchBlock {
  hunks: boolean;
  binary: boolean;
  added: Array<[number, number]>;
}

/**
 * One block per `diff --git` header, in the same order as `--raw`. Only `diff --git` and `@@` lines are read:
 * hunk content always starts with `+`, `-` or a space, so a line of code can never be mistaken for a header,
 * and file names never need to be parsed from the patch (quoting, prefixes and renames do not matter).
 */
function parseBlocks(patch: string): PatchBlock[] {
  const blocks: PatchBlock[] = [];
  let current: PatchBlock | undefined;
  for (const line of patch.split("\n")) {
    if (line.startsWith("diff --git ")) {
      current = { hunks: false, binary: false, added: [] };
      blocks.push(current);
    } else if (
      current &&
      (line.startsWith("Binary files ") || line.startsWith("GIT binary patch"))
    ) {
      current.binary = true;
    } else if (current && line.startsWith("@@")) {
      const match = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
      if (!match) continue;
      current.hunks = true;
      const start = Number(match[1]);
      const count = match[2] === undefined ? 1 : Number(match[2]);
      if (count > 0) current.added.push([start, start + count - 1]);
    }
  }
  return blocks;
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

    let raw: string;
    let patch: string;
    try {
      // textconv and external diff drivers are user configuration that can run programs: never use them (INV-3).
      const common = ["--no-renames", "--no-ext-diff", "--no-textconv"];
      raw = git(["diff", "--raw", "-z", ...common, base, "--"], root);
      patch = git(
        [
          "diff",
          "-U0",
          "--no-color",
          "--src-prefix=a/",
          "--dst-prefix=b/",
          ...common,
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
    const entries = parseRaw(raw);
    const blocks = parseBlocks(patch);
    // D7: if the two listings do not line up, every changed file counts as changed entirely (conservative).
    const aligned = blocks.length === entries.length;
    entries.forEach((entry, i) => {
      // 008: RF-10.H1, RF-10.E1 — a deleted file has no lines to report, but its folders were touched.
      if (entry.status === "D") {
        result.set(entry.path, { all: false, added: [], deleted: true });
        return;
      }
      const block = aligned ? blocks[i] : undefined;
      // A modified file whose patch has no hunk and is not binary changed only its mode: no line is touched.
      if (block && entry.status === "M" && !block.hunks && !block.binary)
        return;
      result.set(
        entry.path,
        block?.hunks
          ? { all: false, added: block.added }
          : { all: true, added: [] }
      );
    });
    untracked();
    return result;
  }
}
