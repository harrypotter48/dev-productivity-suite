export interface FileReader {
  /** Reads a repository file as text; rejects with a readable reason when it cannot (outside the repo, too large, unreadable). */
  read(root: string, file: string): Promise<string>;
}
