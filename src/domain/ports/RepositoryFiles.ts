export interface RepositoryFiles {
  /** Top-level directory of the repository that contains `cwd`; rejects when there is none. */
  root(cwd: string): Promise<string>;
  /** Paths relative to `root`, with `/` separators: tracked files plus new files that are not ignored. */
  list(root: string): Promise<string[]>;
}
