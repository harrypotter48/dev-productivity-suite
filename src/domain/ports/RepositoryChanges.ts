export interface FileChange {
  /** True when every line of the file counts as added (new or untracked files, or an unparseable diff). */
  all: boolean;
  /** Added or modified line ranges (1-based, inclusive). */
  added: Array<[number, number]>;
}

export interface RepositoryChanges {
  /**
   * Files changed since the common ancestor of `ref` and HEAD (default HEAD), including uncommitted
   * and untracked files, with their added lines. Rejects with the cause when it cannot be computed.
   */
  changedSince(root: string, ref?: string): Promise<Map<string, FileChange>>;
}
