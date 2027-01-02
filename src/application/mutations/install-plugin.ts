// 016: RF-2, RF-7 — installs a plugin; the registry changes only once its result is checked.
import path from "node:path";

import {
  findPlugin,
  isReservedName,
  MANIFEST_FILE,
  PluginError,
  type Entry,
  type Manifest,
  type Registry,
} from "../../domain/plugins/plugin.js";
import {
  checkNoSecret,
  highestTag,
  isGitSource,
  subfolderOf,
  tagVersion,
} from "../../domain/plugins/source.js";
import type { PluginBuilder } from "../../domain/ports/PluginBuilder.js";
import type { PluginContract } from "../../domain/ports/PluginContract.js";
import type { PluginOperations } from "../../domain/ports/PluginOperations.js";
import type { PluginSource } from "../../domain/ports/PluginSource.js";
import type { PluginStore } from "../../domain/ports/PluginStore.js";

export interface InstallPorts {
  store: PluginStore;
  source: PluginSource;
  contract: PluginContract;
  builder: PluginBuilder;
  operations: PluginOperations;
}

export interface InstallRequest {
  /** A folder or the URL of a repository, as typed. */
  origin: string;
  /** Where a relative folder is read from. */
  cwd: string;
  path?: string;
  ref?: string;
  link?: boolean;
  core: ReadonlySet<string>;
}

// RF-6.S1: a space before a URL would make it a folder, and an error would show it.
function classify(
  request: InstallRequest
):
  | { url: string; path?: string; ref?: string }
  | { folder: string; link?: boolean } {
  const origin = request.origin.trim();
  const git = isGitSource(origin);
  // RF-2.H1, RF-3.H1, RF-4.H1: what each kind of origin admits.
  if (!git && (request.path !== undefined || request.ref !== undefined))
    throw new PluginError("--path y --ref solo valen para un repositorio Git");
  if (git && request.link)
    throw new PluginError("--link solo vale para una carpeta");
  return git
    ? { url: origin, path: request.path, ref: request.ref }
    : { folder: path.resolve(request.cwd, origin), link: request.link };
}

/** What a source left in the new installation folder. */
export interface Placed {
  origin: Pick<Entry, "kind" | "origin" | "path" | "commit" | "tag">;
  /** The name the manifest must have, when the source already tells. */
  name?: string;
}

async function readManifest(
  ports: InstallPorts,
  folder: string
): Promise<Manifest> {
  return ports.contract.manifest(await ports.source.manifestText(folder));
}

function checkName(
  registry: Registry,
  name: string,
  from: Pick<Entry, "origin" | "path">,
  core: ReadonlySet<string>
): void {
  if (isReservedName(name, core))
    throw new PluginError(`El nombre "${name}" está reservado por DevBooster`);
  const installed = findPlugin(registry, name);
  const elsewhere =
    installed &&
    (installed.origin !== from.origin ||
      (installed.kind === "git" && installed.path !== from.path));
  if (elsewhere)
    throw new PluginError(
      `Ya hay un plugin "${name}" instalado desde ${installed.origin}; elimínalo antes con devbooster plugin remove ${name}`
    );
}

/** What was built must still be the plugin that was asked for, and stay inside its folder. */
async function checkResult(
  ports: InstallPorts,
  root: string,
  subfolder: string,
  name: string
): Promise<Manifest> {
  const folder = path.join(root, subfolder);
  const manifest = await readManifest(ports, folder);
  if (manifest.name !== name)
    throw new PluginError(
      `${MANIFEST_FILE} cambió de nombre al construir: "${manifest.name}"`
    );
  await checkLinks(ports, root);
  await checkEntry(ports, root, folder, manifest);
  return manifest;
}

async function checkEntry(
  ports: InstallPorts,
  root: string,
  folder: string,
  manifest: Manifest
): Promise<void> {
  const entry = await ports.source.entry(
    root,
    path.join(folder, manifest.entry)
  );
  if (entry !== "ok")
    throw new PluginError(
      entry === "missing"
        ? `La entrada "${manifest.entry}" no existe`
        : `La entrada "${manifest.entry}" sale de la carpeta del plugin`
    );
}

async function checkLinks(ports: InstallPorts, root: string): Promise<void> {
  const link = await ports.source.linkOutside(root);
  if (link !== undefined)
    throw new PluginError(`El enlace "${link}" sale del plugin`);
}

export interface Installation {
  name: string;
  version: string;
}

/**
 * Brings a plugin into a new folder, builds it there and records it.
 * `bring` returns `undefined` when there turns out to be nothing to install.
 */
export async function place(
  ports: InstallPorts,
  registry: Registry,
  core: ReadonlySet<string>,
  stop: AbortSignal,
  bring: (root: string) => Promise<Placed | undefined>
): Promise<Installation | undefined> {
  await ports.store.removeUnused(usedFolders(registry));
  const dir = await ports.store.newFolder();
  let kept = false;
  try {
    const root = ports.store.folder(dir);
    const placed = await bring(root);
    if (!placed) return undefined;
    stop.throwIfAborted();
    await checkLinks(ports, root);
    const { path: subfolder } = placed.origin;
    const declared = await readManifest(ports, path.join(root, subfolder));
    if (placed.name !== undefined && declared.name !== placed.name)
      throw new PluginError(
        `${MANIFEST_FILE} dice "${declared.name}" y se esperaba "${placed.name}"`
      );
    // RF-5.S1: a tag of the plugin says which version it holds.
    const { tag, ...origin } = placed.origin;
    const tagged = tag ? tagVersion(declared.name, tag) : undefined;
    if (tagged !== undefined && declared.version !== tagged)
      throw new PluginError(
        `La etiqueta dice ${tagged} y ${MANIFEST_FILE} dice ${declared.version}`
      );
    checkName(registry, declared.name, placed.origin, core);
    if (declared.build)
      await ports.builder.build(
        declared.build,
        path.join(root, subfolder),
        stop
      );
    const manifest = await checkResult(ports, root, subfolder, declared.name);
    if (tagged !== undefined && manifest.version !== tagged)
      throw new PluginError(
        `La etiqueta dice ${tagged} y al construir ${MANIFEST_FILE} dice ${manifest.version}`
      );

    const previous = findPlugin(registry, manifest.name);
    registry.plugins[manifest.name] = {
      version: manifest.version,
      protocol: manifest.protocol,
      enabled: previous?.enabled ?? true,
      ...origin,
      ...(tagged !== undefined ? { tag } : {}),
      dir,
      ...(previous?.dir ? { previousDir: previous.dir } : {}),
    };
    // The last moment to stop: writing the registry is the change.
    stop.throwIfAborted();
    await ports.store.write(registry);
    kept = true;
    return { name: manifest.name, version: manifest.version };
  } finally {
    if (!kept) await ports.store.removeFolder(dir);
  }
}

async function fromFolder(
  ports: InstallPorts,
  folder: string,
  registry: Registry,
  core: ReadonlySet<string>,
  stop: AbortSignal
): Promise<(root: string) => Promise<Placed>> {
  const source = await ports.source.folder(folder);
  if (source === undefined)
    throw new PluginError(`No hay ninguna carpeta en ${folder}`);
  const declared = await readManifest(ports, source);
  const repository = declared.build
    ? await ports.source.repositoryRoot(source)
    : undefined;
  const subfolder = repository ? path.relative(repository, source) : "";
  const origin = { kind: "folder" as const, origin: source, path: subfolder };
  // Before copying anything.
  checkName(registry, declared.name, origin, core);
  return async root => {
    if (repository) await ports.source.copyRepository(repository, root, stop);
    else await ports.source.copyFolder(source, root, stop);
    return { origin, name: declared.name };
  };
}

function fromGit(
  ports: InstallPorts,
  request: { url: string; path?: string; ref?: string },
  stop: AbortSignal
): (root: string) => Promise<Placed> {
  const { url, ref } = request;
  checkNoSecret(url);
  const subfolder = subfolderOf(request.path);
  if (ref?.startsWith("-"))
    throw new PluginError(`La referencia "${ref}" no es válida`);
  return async root => {
    const download = await ports.source.download(url, root, stop);
    let reference = ref;
    let name: string | undefined;
    // RF-5: the name of the main branch says which tags are the plugin's.
    if (reference === undefined) {
      name = ports.contract.name(await download.mainManifestText(subfolder));
      reference = highestTag(name, await download.tags())?.tag;
      if (reference === undefined)
        throw new PluginError(
          `No hay ninguna etiqueta ${name}-vX.Y.Z; indica una referencia con --ref`
        );
    }
    const commit = await download.commit(reference);
    if (commit === undefined)
      throw new PluginError(`No existe la referencia "${reference}"`);
    const named = reference.replace(/^refs\/tags\//, "");
    const isTag = (await download.tags()).includes(named);
    await download.checkout(commit);
    return {
      origin: {
        kind: "git",
        origin: url,
        path: subfolder,
        commit,
        ...(isTag ? { tag: named } : {}),
      },
      name,
    };
  };
}

/** RF-3: the plugin stays in the folder of its author, and is built there. Nothing of it is ever deleted. */
async function link(
  ports: InstallPorts,
  folder: string,
  registry: Registry,
  core: ReadonlySet<string>,
  stop: AbortSignal
): Promise<Installation> {
  const source = await ports.source.folder(folder);
  if (source === undefined)
    throw new PluginError(`No hay ninguna carpeta en ${folder}`);
  const declared = await readManifest(ports, source);
  const origin = { kind: "link" as const, origin: source, path: "" };
  checkName(registry, declared.name, origin, core);
  await ports.store.removeUnused(usedFolders(registry));
  if (declared.build) await ports.builder.build(declared.build, source, stop);
  const manifest = await readManifest(ports, source);
  if (manifest.name !== declared.name)
    throw new PluginError(
      `${MANIFEST_FILE} cambió de nombre al construir: "${manifest.name}"`
    );
  await checkEntry(
    ports,
    (await ports.source.repositoryRoot(source)) ?? source,
    source,
    manifest
  );

  const previous = findPlugin(registry, manifest.name);
  const replaced = previous?.dir ?? previous?.previousDir;
  registry.plugins[manifest.name] = {
    version: manifest.version,
    protocol: manifest.protocol,
    enabled: previous?.enabled ?? true,
    ...origin,
    ...(replaced ? { previousDir: replaced } : {}),
  };
  stop.throwIfAborted();
  await ports.store.write(registry);
  return { name: manifest.name, version: manifest.version };
}

export const installPlugin = (
  ports: InstallPorts,
  request: InstallRequest
): Promise<Installation> =>
  ports.operations.run(async stop => {
    const from = classify(request);
    const registry = await ports.store.read();
    if ("folder" in from && from.link)
      return link(ports, from.folder, registry, request.core, stop);
    const bring =
      "url" in from
        ? fromGit(ports, from, stop)
        : await fromFolder(ports, from.folder, registry, request.core, stop);
    // A `bring` of an installation always brings something.
    return (await place(ports, registry, request.core, stop, bring))!;
  });

/** The folders the registry names; `previousDir` may still be in use by a running command. */
export const usedFolders = (registry: Registry): Set<string> =>
  new Set(
    Object.values(registry.plugins)
      .flatMap(entry => [entry.dir, entry.previousDir])
      .filter((dir): dir is string => dir !== undefined)
  );
