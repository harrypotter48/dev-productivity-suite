// 002: RF-13.S1 (size limit), RF-9.S1 (no reads outside the repository, symlinks included), INV-1, INV-3.
import fs from "node:fs";
import path from "node:path";

import type { FileReader } from "../../domain/ports/FileReader.js";

export const MAX_ANALYZED_BYTES = 2 * 1024 * 1024;

export class ConfinedFileReader implements FileReader {
  async read(root: string, file: string): Promise<string> {
    const real = await fs.promises.realpath(path.join(root, file));
    const rootReal = await fs.promises.realpath(root);
    if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
      throw new Error("el archivo resuelve fuera del repositorio");
    }
    const stat = await fs.promises.stat(real);
    if (!stat.isFile()) throw new Error("no es un archivo");
    if (stat.size > MAX_ANALYZED_BYTES) {
      throw new Error(
        `supera el tamaño máximo de análisis (${MAX_ANALYZED_BYTES} bytes)`
      );
    }
    return fs.promises.readFile(real, "utf8");
  }
}
