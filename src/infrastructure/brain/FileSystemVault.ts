// 012: RF-5.S1, RF-5.S2, RF-22.E1, RF-23.H1, RF-23.S1, INV-1, INV-2, INV-3.
import fs from "node:fs";
import path from "node:path";

import { isReadable, type Access } from "../../domain/brain/access.js";
import type { VaultSource } from "../../domain/ports/VaultSource.js";
import { ConfinedFileReader } from "../fs/ConfinedFileReader.js";

export class FileSystemVault implements VaultSource {
  private readonly reader = new ConfinedFileReader();

  async list(
    root: string,
    access: Access,
    onUnreadable?: (folder: string) => void
  ): Promise<string[]> {
    const found: string[] = [];
    const walk = async (folder: string): Promise<void> => {
      let entries: fs.Dirent[];
      try {
        entries = await fs.promises.readdir(path.join(root, folder), {
          withFileTypes: true,
        });
      } catch (error) {
        if (folder === "") throw error;
        onUnreadable?.(folder.normalize("NFC"));
        return;
      }
      for (const entry of entries) {
        const relative = folder === "" ? entry.name : `${folder}/${entry.name}`;
        if (entry.isDirectory()) {
          // A folder is entered only if a note directly inside it would be readable.
          if (isReadable(`${relative}/nota.md`, access)) await walk(relative);
        } else if (
          entry.isFile() &&
          entry.name.toLowerCase().endsWith(".md") &&
          isReadable(relative, access)
        ) {
          found.push(relative.normalize("NFC"));
        }
      }
    };
    await walk("");
    return found.sort();
  }

  async read(root: string, file: string): Promise<string> {
    let current = root;
    for (const segment of file.split("/")) {
      if (segment === "" || segment === "." || segment === "..") {
        throw new Error("ruta no admitida");
      }
      current = path.join(current, segment);
      if ((await fs.promises.lstat(current)).isSymbolicLink()) {
        throw new Error("los enlaces simbólicos no se siguen");
      }
    }
    return this.reader.read(root, file);
  }
}
