// 013: RF-16, RF-20 — writes a new project and undoes exactly what it created. Never a recursive delete.
import fs from "node:fs";
import path from "node:path";

export type WriteFile = (file: string, content: string) => Promise<void>;
/** Removes what was written; returns the paths that could not be removed. */
export type Undo = () => Promise<string[]>;

export interface WriteOptions {
  signal?: AbortSignal;
  writeFile?: WriteFile;
  removeFile?: (file: string) => Promise<void>;
}

export const INTERRUPTED = "Creación interrumpida";

export async function writeProjectFiles(
  target: string,
  files: ReadonlyMap<string, string>,
  options: WriteOptions = {}
): Promise<Undo> {
  const {
    signal,
    writeFile = (file, content) =>
      fs.promises.writeFile(file, content, { flag: "wx" }),
    removeFile = file => fs.promises.unlink(file),
  } = options;
  const createdFiles: string[] = [];
  const createdDirs: string[] = [];

  const ensureDir = async (dir: string): Promise<void> => {
    try {
      await fs.promises.mkdir(dir);
      createdDirs.push(dir);
    } catch (error) {
      // RF-16.H1: record only the folders created here, parents first.
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "EEXIST") return;
      if (code !== "ENOENT") throw error;
      await ensureDir(path.dirname(dir));
      await ensureDir(dir);
    }
  };

  const undo: Undo = async () => {
    const left: string[] = [];
    // RF-16.F1: what cannot be removed is reported; already gone is fine.
    for (const file of createdFiles.reverse())
      await removeFile(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") left.push(file);
      });
    // rmdir only removes empty folders: whatever somebody else added stays.
    for (const dir of createdDirs.reverse())
      await fs.promises.rmdir(dir).catch(() => left.push(dir));
    createdFiles.length = 0;
    createdDirs.length = 0;
    return left;
  };

  const stopIfAborted = () => {
    // RF-20.H1: an interruption takes the same way out as a failed write.
    if (signal?.aborted) throw new Error(INTERRUPTED);
  };

  try {
    await ensureDir(target);
    for (const [relative, content] of files) {
      stopIfAborted();
      const output = path.join(target, relative);
      await ensureDir(path.dirname(output));
      try {
        await writeFile(output, content);
      } catch (error) {
        // RF-16.S1: a file that was already there is never removed.
        // With `wx` only EEXIST means the file is somebody else's.
        if ((error as NodeJS.ErrnoException).code !== "EEXIST")
          createdFiles.push(output);
        throw error;
      }
      createdFiles.push(output);
    }
    stopIfAborted();
    // RF-16.H1: any failure undoes what was created.
  } catch (error) {
    throw withLeftovers(error, await undo());
  }
  return undo;
}

export function withLeftovers(error: unknown, left: string[]): Error {
  // RF-16.F1, RF-20.F1: the error names what was left behind.
  const message = error instanceof Error ? error.message : String(error);
  return new Error(
    left.length === 0
      ? message
      : `${message}. No se pudo borrar: ${left.join(", ")}`
  );
}
