// 014: RF-11..RF-15 — a project is checked by the version it pins.
import { execFile, spawn, type StdioOptions } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import yaml from "yaml";

import type { FileReader } from "../../domain/ports/FileReader.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { chooseVersion } from "../../domain/project/pinned-version.js";
import { isValidVersionRange } from "../../domain/rules/version.js";
import { projectConfigPath } from "../config/load-run-config.js";

import {
  installedReleases,
  type InstalledRelease,
} from "./installed-releases.js";

export interface PinnedContext {
  cwd: string;
  homeDir: string;
  /** Version of the running tool. */
  version: string;
  files: RepositoryFiles;
  reader: FileReader;
  stderr: (text: string) => void;
  stdio?: StdioOptions;
  /** 015: the folder of the checked project when it is not `cwd`; the other version still runs in `cwd`. */
  pinDir?: string;
}

// RF-11.H1: the commands that judge or run the project; the others use the invoked version.
const PINNABLE = ["check", "run", "config", "explain", "test-rules", "verify"];
const WITH_CONFIG_OPTION = ["check", "config", "test-rules"];
const MAX_CONFIG_BYTES = 2 * 1024 * 1024;
const SIGNALS: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];

const parseYaml = (text: string): unknown =>
  (yaml as unknown as { parse(text: string, options: object): unknown }).parse(
    text,
    { merge: true, logLevel: "error" }
  );

/** The file of `--config`, read as commander does: the last one wins. */
function explicitConfig(args: string[]): string | undefined {
  if (!WITH_CONFIG_OPTION.includes(args[0])) return undefined;
  const end = args.indexOf("--");
  const own = end < 0 ? args : args.slice(0, end);
  let found: string | undefined;
  own.forEach((arg, index) => {
    if (arg === "--config") found = own[index + 1];
    else if (arg.startsWith("--config=")) found = arg.slice("--config=".length);
  });
  return found;
}

/** RF-11.E1: the version of the root applies from any folder; outside Git, the current one is the root. */
const rootOf = (
  context: PinnedContext,
  findMarker = false
): Promise<string> => {
  // 015: RF-11.E2 — `verify --root` says which project is checked.
  const folder = context.pinDir ?? context.cwd;
  return context.files
    .root(folder)
    .catch(() => (findMarker ? repositoryAbove(folder) : folder));
};

/** 015: RF-11.H1 — when Git refuses a repository, `verify` must still find its configuration. */
async function repositoryAbove(folder: string): Promise<string> {
  for (let current = folder; ; current = path.dirname(current)) {
    if (await isThere(path.join(current, ".git"))) return current;
    if (path.dirname(current) === current) return folder;
  }
}

/** 015: anything but "it does not exist" means there is something there. */
const isThere = (file: string): Promise<boolean> =>
  fs.lstat(file).then(
    () => true,
    (error: NodeJS.ErrnoException) => error.code !== "ENOENT"
  );

/** 015: RF-11.F2 — only a configuration that plainly is not there counts as none. */
async function hasConfig(root: string): Promise<boolean> {
  // A `--root` that is not a folder is a bad argument: the check itself says so.
  const isFolder = await fs.stat(root).then(
    stat => stat.isDirectory(),
    () => false
  );
  if (!isFolder) return false;
  const folder = path.join(root, path.dirname(projectConfigPath));
  if (!(await isThere(folder))) return false;
  const reachable = await fs.stat(folder).then(
    () => true,
    () => false
  );
  return !reachable || isThere(path.join(root, projectConfigPath));
}

const isFile = (file: string): Promise<boolean> =>
  fs.stat(file).then(
    stat => stat.isFile(),
    () => false
  );

/** INV-2: whatever is inside the project is content of the project, even if `HOME` points there. */
async function outsideProject(
  releases: InstalledRelease[],
  context: PinnedContext,
  findMarker = false
): Promise<InstalledRelease[]> {
  // 015: the folder excluded is the same one the pin was read from.
  const root = await fs.realpath(await rootOf(context, findMarker));
  const found = await Promise.all(
    releases.map(async release => {
      const relative = path.relative(root, await fs.realpath(release.main));
      // `..ci` is a folder inside; only `..` itself leads out.
      return relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)
        ? release
        : undefined;
    })
  );
  return found.filter(
    (release): release is InstalledRelease => release !== undefined
  );
}

/** The `version` of the configuration that applies; a file that cannot be read is reported by the command itself. */
async function readPin(
  args: string[],
  context: PinnedContext
): Promise<{ file: string; value?: unknown; unreadable?: true } | undefined> {
  const explicit = explicitConfig(args);
  try {
    let file = projectConfigPath;
    let text: string;
    if (explicit !== undefined) {
      file = path.resolve(context.cwd, explicit);
      const stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > MAX_CONFIG_BYTES) return undefined;
      text = await fs.readFile(file, "utf8");
    } else {
      const root = await rootOf(context, args[0] === "verify");
      try {
        text = await context.reader.read(root, projectConfigPath);
      } catch {
        // RF-12.F1: `run` reads its file by other means, so it would go on ignoring the pin.
        // 015: RF-11.F2 — `verify` reads it for nothing else, so nobody would report it.
        const broken =
          args[0] === "verify"
            ? await hasConfig(root)
            : args[0] === "run" &&
              (await isFile(path.join(root, projectConfigPath)));
        return broken ? { file, unreadable: true } : undefined;
      }
    }
    let raw: unknown;
    try {
      raw = parseYaml(text);
    } catch {
      // 015: RF-11.F2 — the other commands report their broken file themselves.
      return args[0] === "verify" ? { file, unreadable: true } : undefined;
    }
    if (raw === null || raw === undefined) return undefined;
    // 015: RF-11.F2 — text or a list where keys belong may hide a pin.
    if (typeof raw !== "object" || Array.isArray(raw))
      return args[0] === "verify" ? { file, unreadable: true } : undefined;
    const value = (raw as { version?: unknown }).version;
    // RF-13.H1.
    return value === undefined ? undefined : { file, value };
  } catch {
    return undefined;
  }
}

const shown = (value: unknown): string => {
  try {
    return JSON.stringify(value);
  } catch {
    return "una referencia circular";
  }
};

/** RF-11.S1: no shell; the arguments arrive as they were typed. */
function execute(
  main: string,
  args: string[],
  context: PinnedContext
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [main, ...args], {
      cwd: context.cwd,
      stdio: context.stdio ?? "inherit",
    });
    // The other version ends first, so it can clean up before the prompt returns.
    const forward = (signal: NodeJS.Signals) => void child.kill(signal);
    for (const signal of SIGNALS) process.on(signal, forward);
    const done = () => {
      for (const signal of SIGNALS) process.off(signal, forward);
    };
    child.on("error", error => {
      done();
      reject(error);
    });
    child.on("close", (code, signal) => {
      done();
      resolve(code ?? 128 + (signal ? os.constants.signals[signal] : 0));
    });
  });
}

type Selection =
  | { kind: "invoked" }
  | { kind: "release"; release: InstalledRelease; file: string }
  | { kind: "blocked"; message: string };

/** Which version answers for this project. */
async function selectRelease(
  args: string[],
  context: PinnedContext
): Promise<Selection> {
  const pin = await readPin(args, context);
  if (!pin) return { kind: "invoked" };
  const { file, value } = pin;
  if (pin.unreadable)
    return {
      kind: "blocked",
      message: `${file}: no se puede leer para saber qué versión usar (¿YAML inválido, enlace fuera del repositorio o demasiado grande?)\n`,
    };
  // RF-15.F1, RF-15.S1: an invalid value is named and nothing else is run.
  const range = typeof value === "string" ? value : "";
  if (!isValidVersionRange(range))
    return {
      kind: "blocked",
      message: `${file}: version: debe ser X.Y.Z, ^X.Y.Z, ~X.Y.Z o >=X.Y.Z (dice ${shown(value)})\n`,
    };
  const releases = await outsideProject(
    await installedReleases(context.homeDir),
    context,
    args[0] === "verify"
  );
  const choice = chooseVersion(
    range,
    context.version,
    releases.map(release => release.version)
  );
  if (choice.kind === "invoked") return { kind: "invoked" };
  if (choice.kind === "missing")
    // RF-12.H1, RF-12.S1, INV-1: say how to install it; never download it.
    return {
      kind: "blocked",
      message: `${file}: la versión pedida ${range} no está instalada (se ejecuta ${context.version}). Instálala con: rigorkit update --devbooster-version ${choice.install}\n`,
    };
  const release = releases.find(item => item.version === choice.version)!;
  return { kind: "release", release, file };
}

/** 015: RF-12 — asks an installed version what it can answer. */
function releaseSupports(
  main: string,
  name: string,
  context: PinnedContext
): Promise<boolean> {
  return new Promise(resolve => {
    execFile(
      process.execPath,
      [main, "supports", name],
      { cwd: context.pinDir ?? context.cwd, timeout: 10_000 },
      (error, stdout) =>
        resolve(!error && stdout.trim() === "devbooster-supports-v1")
    );
  });
}

/** 015: RF-12.H1 — whether the version that would check this project answers `supports name`. */
export async function pinnedSupports(
  name: string,
  context: PinnedContext
): Promise<boolean> {
  const selection = await selectRelease(["verify"], context);
  if (selection.kind === "invoked") return true;
  return (
    selection.kind === "release" &&
    releaseSupports(selection.release.main, name, context)
  );
}

/** The exit code when the command was already answered here; undefined to go on with this version. */
export async function runPinnedVersion(
  args: string[],
  context: PinnedContext
): Promise<number | undefined> {
  if (!PINNABLE.includes(args[0])) return undefined;
  const selection = await selectRelease(args, context);
  if (selection.kind === "invoked") return undefined;
  if (selection.kind === "blocked") {
    context.stderr(selection.message);
    return 2;
  }
  const { release, file } = selection;
  // 015: RF-11.F1 — a version without the check would only answer with a usage error.
  if (
    args[0] === "verify" &&
    !(await releaseSupports(release.main, `verify-${args[1]}`, context))
  ) {
    context.stderr(
      `${file}: la versión ${release.version} que pide el proyecto no tiene \`verify ${args[1]}\`; sube \`version:\`\n`
    );
    return 2;
  }
  return execute(release.main, args, context);
}
