// 014: RF-11, RF-12, INV-1, INV-2 — the versions already installed on this machine. Only reads.
import fs from "node:fs/promises";
import path from "node:path";

export interface InstalledRelease {
  version: string;
  main: string;
}

// The installer names each release folder after the commit it was built from.
const RELEASE = /^[0-9a-f]{40}$/;
const VERSION = /^\d+\.\d+\.\d+$/;

async function read(folder: string): Promise<InstalledRelease | undefined> {
  const dist = path.join(folder, "dist");
  const main = path.join(dist, "main.js");
  const manifest = path.join(folder, "package.json");
  try {
    // INV-2: `lstat`, so a link never takes the execution somewhere else.
    const real =
      (await fs.lstat(folder)).isDirectory() &&
      (await fs.lstat(dist)).isDirectory() &&
      (await fs.lstat(main)).isFile() &&
      (await fs.lstat(manifest)).isFile();
    if (!real) return undefined;
    const pkg = JSON.parse(await fs.readFile(manifest, "utf8")) as {
      name?: unknown;
      version?: unknown;
    };
    return pkg.name === "devbooster" &&
      typeof pkg.version === "string" &&
      VERSION.test(pkg.version)
      ? { version: pkg.version, main }
      : undefined;
  } catch {
    // RF-12.E1: a half installed version does not count.
    return undefined;
  }
}

export async function installedReleases(
  homeDir: string
): Promise<InstalledRelease[]> {
  // INV-2: a relative home would point into the current folder, which can be a project.
  if (!path.isAbsolute(homeDir)) return [];
  const root = path.join(homeDir, ".dev-productivity-suite", "releases");
  const names = await fs.readdir(root).catch((): string[] => []);
  const found = await Promise.all(
    names
      .filter(name => RELEASE.test(name))
      .sort()
      .map(name => read(path.join(root, name)))
  );
  return found.filter(
    (release): release is InstalledRelease => release !== undefined
  );
}
