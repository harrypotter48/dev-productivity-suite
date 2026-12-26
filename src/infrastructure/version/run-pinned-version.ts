// 014: RF-11..RF-15 — a project is checked by the version it pins.
import type { StdioOptions } from "node:child_process";

import type { FileReader } from "../../domain/ports/FileReader.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";

export interface PinnedContext {
  cwd: string;
  homeDir: string;
  /** Version of the running tool. */
  version: string;
  files: RepositoryFiles;
  reader: FileReader;
  stderr: (text: string) => void;
  stdio?: StdioOptions;
}

/** The exit code when the command was already answered here; undefined to go on with this version. */
export async function runPinnedVersion(
  _args: string[],
  _context: PinnedContext
): Promise<number | undefined> {
  return undefined;
}
