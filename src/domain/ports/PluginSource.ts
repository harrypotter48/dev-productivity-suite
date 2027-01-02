export interface PluginSource {
  /** The real path of a folder, or `undefined` when there is none. */
  folder(path: string): Promise<string | undefined>;
  manifestText(folder: string): Promise<string>;
  /** The folder that holds the repository of `folder`. */
  repositoryRoot(folder: string): Promise<string | undefined>;
  /** Copies what Git lists of a repository; links stay links. */
  copyRepository(root: string, to: string): Promise<void>;
  copyFolder(from: string, to: string): Promise<void>;
  /** A link of `root` that leads out of it. */
  linkOutside(root: string): Promise<string | undefined>;
  /** Whether `file` is a file that stays inside `root` once links are followed. */
  entry(root: string, file: string): Promise<"ok" | "missing" | "outside">;
}
