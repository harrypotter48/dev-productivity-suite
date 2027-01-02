/** A repository brought into a folder, not yet at any version. */
export interface PluginDownload {
  /** The manifest of `subfolder` in the main branch. */
  mainManifestText(subfolder: string): Promise<string>;
  tags(): Promise<string[]>;
  /** 019: RF-2.H1 — the folders of the main branch that hold a manifest; `""` is the root. */
  manifestFolders(): Promise<{ folder: string; link: boolean }[]>;
  /** The commit of a tag, a branch or a commit. */
  commit(reference: string): Promise<string | undefined>;
  /** Leaves the files of `commit`, without anything of Git. */
  checkout(commit: string): Promise<void>;
}

export interface PluginSource {
  /** Gives `work` an empty folder that is deleted afterwards. */
  scratch<T>(work: (folder: string) => Promise<T>): Promise<T>;
  download(url: string, to: string, stop: AbortSignal): Promise<PluginDownload>;
  /** The real path of a folder, or `undefined` when there is none. */
  folder(path: string): Promise<string | undefined>;
  manifestText(folder: string): Promise<string>;
  /**
   * The folder that holds the repository of `folder`. A repository that holds the home folder
   * is not a plugin's: it is none, so that nothing private is copied or reached.
   */
  repositoryRoot(folder: string): Promise<string | undefined>;
  /** Copies what Git lists of a repository; links stay links. */
  copyRepository(root: string, to: string, stop: AbortSignal): Promise<void>;
  copyFolder(from: string, to: string, stop: AbortSignal): Promise<void>;
  /** A link of `root` that leads out of it. */
  linkOutside(root: string): Promise<string | undefined>;
  /** Whether `file` is a file that stays inside `root` once links are followed. */
  entry(root: string, file: string): Promise<"ok" | "missing" | "outside">;
}
