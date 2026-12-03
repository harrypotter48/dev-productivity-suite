// 005: RF-10.H1, RF-10.E1 (changed files and folders), RF-13.H1, RF-13.E1, RF-13.F1 (introduced by line or by file), RF-14.H1, RF-14.F1 (new and deleted files). 008: RF-10 to RF-13 (deleted paths touch their folders).
import type { Finding } from "../../domain/entities/Finding.js";
import type { FileChange } from "../../domain/ports/RepositoryChanges.js";
import { isFileLevel } from "../../domain/rules/finding.js";

/** A finding is in a changed file, or (file-level findings on a folder) under a folder where a file changed. */
export function isChanged(
  finding: Finding,
  changes: ReadonlyMap<string, FileChange>
): boolean {
  const own = changes.get(finding.file);
  // 008: RF-12.H1, RF-13.H1 — a deleted path has no findings of its own; it only touches the folders above it.
  if (own && !own.deleted) return true;
  if (!isFileLevel(finding)) return false;
  const prefix = `${finding.file}/`;
  for (const file of changes.keys()) if (file.startsWith(prefix)) return true;
  return false;
}

/** By line for findings with their own line; by file (or folder) for file-level findings. */
export function isIntroduced(
  finding: Finding,
  changes: ReadonlyMap<string, FileChange>
): boolean {
  if (isFileLevel(finding)) return isChanged(finding, changes);
  const change = changes.get(finding.file);
  // RF-12.H1, RF-12.F1: a deleted path is not introduced by line.
  if (!change || change.deleted) return false;
  return (
    change.all ||
    change.added.some(
      ([from, to]) => finding.line >= from && finding.line <= to
    )
  );
}
