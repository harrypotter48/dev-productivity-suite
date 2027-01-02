// 017: RF-1, RF-4, RF-5 — writes the template beside its destination, then moves it in whole.
// RF-4.H1, RF-4.E1, RF-4.F1, RF-4.S1.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PluginError } from "../../domain/plugins/plugin.js";
import type { PluginScaffold } from "../../domain/ports/PluginScaffold.js";

const TEMPLATE = fileURLToPath(
  new URL("../../../lib/plugin-template", import.meta.url)
);

/** npm leaves `.gitignore` out of a package, so the template keeps it without the dot. */
const written = (file: string): string =>
  file === "gitignore" ? ".gitignore" : file;

async function fill(from: string, to: string, name: string): Promise<void> {
  for (const entry of await fs.readdir(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, written(entry.name));
    if (entry.isDirectory()) {
      await fs.mkdir(target);
      await fill(source, target, name);
    } else {
      const content = await fs.readFile(source, "utf8");
      await fs.writeFile(target, content.split("__NAME__").join(name));
    }
  }
}

/** Moves the written plugin into an empty folder, which stays the same one. */
async function moveInto(from: string, to: string): Promise<void> {
  const moved: string[] = [];
  try {
    for (const entry of await fs.readdir(from)) {
      await fs.rename(path.join(from, entry), path.join(to, entry));
      moved.push(entry);
    }
  } catch (error) {
    for (const entry of moved)
      await fs.rm(path.join(to, entry), { recursive: true, force: true });
    throw error;
  }
  await fs.rmdir(from);
}

/**
 * RF-4: whatever is there stays, unless it is an empty folder of its own.
 * Says whether that folder is there.
 */
async function checkFree(folder: string): Promise<boolean> {
  const found = await fs.lstat(folder).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (found && (!found.isDirectory() || (await fs.readdir(folder)).length > 0))
    throw new PluginError(`${folder} ya existe y no es una carpeta vacía`, 1);
  return found !== undefined;
}

/** Removes the folders this run made, while they are empty. */
async function removeMade(folder: string, first: string): Promise<void> {
  for (let each = folder; ; each = path.dirname(each)) {
    await fs.rmdir(each).catch(() => undefined);
    if (each === first || each === path.dirname(each)) return;
  }
}

export class FileSystemPluginScaffold implements PluginScaffold {
  async write(folder: string, name: string): Promise<void> {
    const parent = path.dirname(folder);
    let made: string | undefined;
    let temporary: string | undefined;
    let done = false;
    try {
      const exists = await checkFree(folder);
      made = await fs.mkdir(parent, { recursive: true });
      temporary = await fs.mkdtemp(path.join(parent, ".devbooster-create-"));
      await fill(TEMPLATE, temporary, name);
      if (exists) await moveInto(temporary, folder);
      else {
        // `mkdtemp` gives the owner alone; the plugin is a folder like any other.
        await fs.chmod(temporary, 0o777 & ~process.umask());
        await fs.rename(temporary, folder);
      }
      done = true;
    } catch (error) {
      if (error instanceof PluginError) throw error;
      throw new PluginError(
        `No se pudo crear ${folder}: ${(error as Error).message}`,
        1
      );
    } finally {
      if (!done) {
        if (temporary) await fs.rm(temporary, { recursive: true, force: true });
        if (made) await removeMade(parent, made);
      }
    }
  }
}
