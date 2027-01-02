// 016: the data of the plugins lives under `~/.devbooster/`.
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { PluginError, type Registry } from "../../domain/plugins/plugin.js";
import type { PluginStore } from "../../domain/ports/PluginStore.js";

import { git } from "./git.js";

const NAME = /^[a-z][a-z0-9-]*$/;
const FOLDER = /^[0-9a-f]+$/;

export function dataFolder(): string {
  const home = os.homedir();
  if (!path.isAbsolute(home))
    throw new PluginError("HOME no es una ruta absoluta");
  return path.join(home, ".devbooster");
}

const isEntry = (value: unknown): boolean => {
  const entry = value as Record<string, unknown> | null;
  const folder = (dir: unknown) =>
    dir === undefined || (typeof dir === "string" && FOLDER.test(dir));
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof entry.version === "string" &&
    typeof entry.protocol === "number" &&
    typeof entry.enabled === "boolean" &&
    ["folder", "link", "git"].includes(entry.kind as string) &&
    typeof entry.origin === "string" &&
    typeof entry.path === "string" &&
    (entry.kind === "link" || typeof entry.dir === "string") &&
    folder(entry.dir) &&
    folder(entry.previousDir)
  );
};

/** Anything but "it does not exist" means there is something there. */
const exists = (file: string): Promise<boolean> =>
  fs.lstat(file).then(
    () => true,
    (error: NodeJS.ErrnoException) => error.code !== "ENOENT"
  );

export class FileSystemPluginStore implements PluginStore {
  constructor(private readonly base = dataFolder()) {}

  private get registry(): string {
    return path.join(this.base, "registry.json");
  }

  async read(): Promise<Registry> {
    let text: string;
    try {
      text = await fs.readFile(this.registry, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return { schema: 1, plugins: {} };
      throw this.unreadable((error as Error).message);
    }
    await this.checkNotVersioned();
    let value: Registry;
    try {
      value = JSON.parse(text) as Registry;
    } catch (error) {
      throw this.unreadable((error as Error).message);
    }
    if (
      value?.schema !== 1 ||
      typeof value.plugins !== "object" ||
      value.plugins === null ||
      !Object.entries(value.plugins).every(
        ([name, entry]) => NAME.test(name) && isEntry(entry)
      )
    )
      throw this.unreadable("no tiene el formato esperado");
    return value;
  }

  private unreadable(cause: string): PluginError {
    return new PluginError(
      `No se puede leer el registro de plugins ${this.registry}: ${cause}`
    );
  }

  /** INV-1: a registry that comes with a repository was not installed by the user. */
  private async checkNotVersioned(): Promise<void> {
    const file = await fs.realpath(this.registry);
    let folder = path.dirname(file);
    while (!(await exists(path.join(folder, ".git")))) {
      if (path.dirname(folder) === folder) return;
      folder = path.dirname(folder);
    }
    // `icase`: on a file system that ignores case, Git may keep the name in another one.
    const { status, stderr } = await git(folder, [
      "ls-files",
      "--error-unmatch",
      "--",
      `:(top,literal,icase)${path.relative(folder, file)}`,
    ]);
    if (status === 0)
      throw this.unreadable("está versionado en un repositorio Git");
    if (status !== 1) throw this.unreadable(stderr.trim());
  }

  async write(registry: Registry): Promise<void> {
    await fs.mkdir(this.base, { recursive: true });
    const temporary = `${this.registry}.${process.pid}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(registry, null, 2) + "\n");
    await fs.rename(temporary, this.registry);
  }

  async newFolder(): Promise<string> {
    const id = randomBytes(8).toString("hex");
    await fs.mkdir(this.folder(id), { recursive: true });
    return id;
  }

  folder(id: string): string {
    if (!FOLDER.test(id)) throw this.unreadable(`carpeta no válida "${id}"`);
    return path.join(this.base, "plugins", id);
  }

  async removeFolder(id: string): Promise<void> {
    await fs.rm(this.folder(id), { recursive: true, force: true });
  }

  async removeUnused(keep: ReadonlySet<string>): Promise<void> {
    const names = await fs
      .readdir(path.join(this.base, "plugins"))
      .catch(() => [] as string[]);
    for (const name of names)
      if (FOLDER.test(name) && !keep.has(name)) await this.removeFolder(name);
  }

  async ownFolders(name: string) {
    const configDir = path.join(this.base, "config", name);
    const stateDir = path.join(this.base, "state", name);
    await fs.mkdir(configDir, { recursive: true });
    await fs.mkdir(stateDir, { recursive: true });
    return { configDir, stateDir };
  }
}
