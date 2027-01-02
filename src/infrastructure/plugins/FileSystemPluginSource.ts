// 016: RF-2 — reads and copies the folder of a plugin; links are never followed while copying.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { MANIFEST_FILE, PluginError } from "../../domain/plugins/plugin.js";
import type {
  PluginDownload,
  PluginSource,
} from "../../domain/ports/PluginSource.js";

import { dataFolder } from "./FileSystemPluginStore.js";
import { git } from "./git.js";

const MAX_MANIFEST_BYTES = 256 * 1024;

const inside = (root: string, file: string): boolean => {
  const relative = path.relative(root, file);
  return relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative);
};

/** Where `target`, read from `folder`, would lead, following the links that are there step by step. */
async function leadsTo(
  folder: string,
  target: string,
  depth = 0
): Promise<string> {
  let current = path.isAbsolute(target) ? path.parse(target).root : folder;
  for (const part of target.split(path.sep)) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      current = path.dirname(current);
      continue;
    }
    const next = path.join(current, part);
    const link = await fs.readlink(next).catch(() => undefined);
    if (link === undefined) current = next;
    else if (depth < 40) current = await leadsTo(current, link, depth + 1);
    else throw new PluginError(`El enlace "${next}" no termina`);
  }
  return current;
}

/** Whether a folder of the repository is a link, or is under one; one that leaves it is rejected. */
async function linkedFolders(
  root: string
): Promise<(folder: string) => Promise<boolean>> {
  const real = await fs.realpath(root);
  const known = new Map<string, boolean>([[".", false]]);
  const linked = async (folder: string): Promise<boolean> => {
    const cached = known.get(folder);
    if (cached !== undefined) return cached;
    let result = await linked(path.dirname(folder));
    if (!result) {
      const file = path.join(root, folder);
      const stat = await fs.lstat(file).catch(() => undefined);
      if (stat?.isSymbolicLink()) {
        const target = await fs
          .realpath(file)
          .catch(async () =>
            path.resolve(path.dirname(file), await fs.readlink(file))
          );
        if (!inside(real, target))
          throw new PluginError(`El enlace "${folder}" sale del repositorio`);
        result = true;
      }
    }
    known.set(folder, result);
    return result;
  };
  return linked;
}

/** INV-1: Git runs from the data folder or inside what it downloaded, never from the current folder. */
async function download(
  url: string,
  to: string,
  stop: AbortSignal
): Promise<PluginDownload> {
  // 019: RF-5.H1 — with nothing installed there is no folder to run Git from yet.
  await fs.mkdir(dataFolder(), { recursive: true });
  const configured = await git(
    dataFolder(),
    ["config", "--get", "core.sshCommand"],
    stop
  );
  const run = (folder: string, args: string[]) =>
    git(folder, args, stop, configured.status === 0);
  const cloned = await run(dataFolder(), [
    "clone",
    "--quiet",
    "--no-checkout",
    "--no-recurse-submodules",
    "--",
    url,
    to,
  ]);
  if (cloned.status !== 0)
    throw new PluginError(
      `No se pudo descargar el repositorio: ${cloned.stderr.trim()}`,
      1
    );
  return {
    async mainManifestText(subfolder) {
      const file = path.posix.join(subfolder, MANIFEST_FILE);
      const missing = `Falta ${file} en la rama principal`;
      // RF-1.F1: the same limit as on disk, asked before a huge file is held in memory.
      const sized = await run(to, ["cat-file", "-s", `HEAD:${file}`]);
      if (sized.status !== 0) throw new PluginError(missing);
      if (Number(sized.stdout) > MAX_MANIFEST_BYTES)
        throw new PluginError(`${file} no es un manifiesto`);
      const shown = await run(to, ["show", `HEAD:${file}`]);
      if (shown.status !== 0) throw new PluginError(missing);
      return shown.stdout;
    },
    async tags() {
      const listed = await run(to, ["tag", "--list"]);
      return listed.stdout.split("\n").filter(Boolean);
    },
    // 019: RF-2.E1, RF-2.F1, RF-2.S1 — read from the tree: nothing is checked out or followed.
    async manifestFolders() {
      const head = await run(to, ["rev-parse", "--verify", "--quiet", "HEAD"]);
      if (head.status !== 0) {
        // Only a repository without any branch or tag is empty.
        const any = await run(to, ["for-each-ref", "--count=1"]);
        if (any.stdout.trim() === "") return [];
        throw new PluginError("El repositorio no tiene rama principal", 1);
      }
      const listed = await run(to, ["ls-tree", "-r", "-z", "HEAD"]);
      if (listed.status !== 0)
        throw new PluginError(
          `Git no puede leer la rama principal: ${listed.stderr.trim()}`,
          1
        );
      return listed.stdout.split("\0").flatMap(line => {
        const tab = line.indexOf("\t");
        const parts = line.slice(tab + 1).split("/");
        if (tab < 0 || parts.pop() !== MANIFEST_FILE) return [];
        if (parts.includes("node_modules")) return [];
        return [{ folder: parts.join("/"), link: line.startsWith("120000") }];
      });
    },
    async commit(reference) {
      for (const candidate of [
        `refs/tags/${reference}`,
        `refs/remotes/origin/${reference}`,
        reference,
      ]) {
        const found = await run(to, [
          "rev-parse",
          "--verify",
          "--quiet",
          "--end-of-options",
          `${candidate}^{commit}`,
        ]);
        if (found.status === 0) return found.stdout.trim();
      }
      return undefined;
    },
    async checkout(commit) {
      const reset = await run(to, ["reset", "--quiet", "--hard", commit]);
      if (reset.status !== 0)
        throw new PluginError(
          `Git no puede sacar ${commit}: ${reset.stderr.trim()}`,
          1
        );
      await fs.rm(path.join(to, ".git"), { recursive: true, force: true });
    },
  };
}

export class FileSystemPluginSource implements PluginSource {
  async scratch<T>(work: (folder: string) => Promise<T>): Promise<T> {
    const folder = await fs.mkdtemp(
      path.join(os.tmpdir(), "devbooster-plugin-")
    );
    try {
      return await work(await fs.realpath(folder));
    } finally {
      await fs.rm(folder, { recursive: true, force: true });
    }
  }

  download = download;

  async folder(folder: string): Promise<string | undefined> {
    try {
      const real = await fs.realpath(folder);
      return (await fs.stat(real)).isDirectory() ? real : undefined;
    } catch {
      return undefined;
    }
  }

  async manifestText(folder: string): Promise<string> {
    const file = path.join(folder, MANIFEST_FILE);
    try {
      const stat = await fs.stat(file);
      if (stat.isFile() && stat.size <= MAX_MANIFEST_BYTES)
        return await fs.readFile(file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT")
        throw new PluginError(`No se puede leer ${file}`);
      throw new PluginError(`Falta ${file}`);
    }
    throw new PluginError(`${file} no es un manifiesto`);
  }

  async repositoryRoot(folder: string): Promise<string | undefined> {
    // A repository that holds the home folder is not the plugin's: copying it would copy what is private there.
    const home = await fs.realpath(os.homedir()).catch(() => os.homedir());
    for (let current = folder; ; current = path.dirname(current)) {
      const found = await fs.lstat(path.join(current, ".git")).then(
        () => true,
        () => false
      );
      if (found) return inside(current, home) ? undefined : current;
      if (path.dirname(current) === current) return undefined;
    }
  }

  async copyRepository(
    root: string,
    to: string,
    stop: AbortSignal
  ): Promise<void> {
    const listed = await git(
      root,
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      stop
    );
    if (listed.status !== 0)
      throw new PluginError(
        `Git no puede listar ${root}: ${listed.stderr.trim()}`,
        1
      );
    const linkedFolder = await linkedFolders(root);
    for (const file of listed.stdout.split("\0").filter(Boolean)) {
      stop.throwIfAborted();
      // Under a link nothing is copied: the link itself is, if Git lists it.
      if (await linkedFolder(path.dirname(file))) continue;
      const from = path.join(root, file);
      const target = path.join(to, file);
      const stat = await fs.lstat(from).catch(() => undefined);
      // Deleted but still in the index, or a submodule, which is a folder.
      if (!stat || stat.isDirectory()) continue;
      await fs.mkdir(path.dirname(target), { recursive: true });
      if (stat.isSymbolicLink())
        await fs.symlink(await fs.readlink(from), target);
      else if (stat.isFile()) await fs.copyFile(from, target);
    }
  }

  async copyFolder(from: string, to: string, stop: AbortSignal): Promise<void> {
    await fs.cp(from, to, {
      recursive: true,
      verbatimSymlinks: true,
      filter: source => {
        stop.throwIfAborted();
        return path.basename(source) !== ".git";
      },
    });
  }

  async linkOutside(root: string): Promise<string | undefined> {
    const real = await fs.realpath(root);
    const pending = [real];
    while (pending.length > 0) {
      const folder = pending.pop()!;
      for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) pending.push(file);
        else if (entry.isSymbolicLink()) {
          // A link that leads nowhere is judged by where it would lead.
          const target = await fs
            .realpath(file)
            .catch(async () => leadsTo(folder, await fs.readlink(file)));
          if (!inside(real, target)) return path.relative(real, file);
        }
      }
    }
    return undefined;
  }

  async entry(
    root: string,
    file: string
  ): Promise<"ok" | "missing" | "outside"> {
    let real: string;
    try {
      real = await fs.realpath(file);
      if (!(await fs.stat(real)).isFile()) return "missing";
    } catch {
      return "missing";
    }
    return inside(await fs.realpath(root), real) ? "ok" : "outside";
  }
}
