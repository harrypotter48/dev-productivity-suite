import type { Access } from "../brain/access.js";

export interface VaultSource {
  /** Readable notes for this access, as NFC relative paths with "/", sorted. Never follows symlinks. */
  list(root: string, access: Access): Promise<string[]>;
  /** Text of one note; rejects with a readable reason (symlink, too large, unreadable). */
  read(root: string, path: string): Promise<string>;
}
