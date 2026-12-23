import type { Access } from "../../domain/brain/access.js";
import type { VaultSource } from "../../domain/ports/VaultSource.js";

/** Scaffolding: 012-brain T2. */
export class FileSystemVault implements VaultSource {
  async list(_root: string, _access: Access): Promise<string[]> {
    return [];
  }

  async read(_root: string, _path: string): Promise<string> {
    return "";
  }
}
