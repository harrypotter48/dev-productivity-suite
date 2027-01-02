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
  /** A folder, already absolute. */
  folder: string;
  core: ReadonlySet<string>;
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
  if (installed && installed.origin !== from.origin)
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
  return manifest;
}

async function checkLinks(ports: InstallPorts, root: string): Promise<void> {
  const link = await ports.source.linkOutside(root);
  if (link !== undefined)
    throw new PluginError(`El enlace "${link}" sale del plugin`);
}

export const installPlugin = (
  ports: InstallPorts,
  request: InstallRequest
): Promise<{ name: string; version: string }> =>
  ports.operations.run(stop => install(ports, request, stop));

async function install(
  ports: InstallPorts,
  request: InstallRequest,
  stop: AbortSignal
): Promise<{ name: string; version: string }> {
  const source = await ports.source.folder(request.folder);
  if (source === undefined)
    throw new PluginError(`No hay ninguna carpeta en ${request.folder}`);
  const declared = await readManifest(ports, source);
  const registry = await ports.store.read();
  const repository = declared.build
    ? await ports.source.repositoryRoot(source)
    : undefined;
  const subfolder = repository ? path.relative(repository, source) : "";
  checkName(
    registry,
    declared.name,
    { origin: source, path: subfolder },
    request.core
  );

  await ports.store.removeUnused(usedFolders(registry));
  const dir = await ports.store.newFolder();
  try {
    const root = ports.store.folder(dir);
    if (repository) await ports.source.copyRepository(repository, root);
    else await ports.source.copyFolder(source, root);
    await checkLinks(ports, root);
    stop.throwIfAborted();
    if (declared.build)
      await ports.builder.build(
        declared.build,
        path.join(root, subfolder),
        stop
      );
    const manifest = await checkResult(ports, root, subfolder, declared.name);

    const previous = findPlugin(registry, manifest.name);
    registry.plugins[manifest.name] = {
      version: manifest.version,
      protocol: manifest.protocol,
      enabled: previous?.enabled ?? true,
      kind: "folder",
      origin: source,
      path: subfolder,
      dir,
      ...(previous?.dir ? { previousDir: previous.dir } : {}),
    };
    // The last moment to stop: writing the registry is the change.
    stop.throwIfAborted();
    await ports.store.write(registry);
    return { name: manifest.name, version: manifest.version };
  } catch (error) {
    await ports.store.removeFolder(dir);
    throw error;
  }
}

/** The folders the registry names; `previousDir` may still be in use by a running command. */
export const usedFolders = (registry: Registry): Set<string> =>
  new Set(
    Object.values(registry.plugins)
      .flatMap(entry => [entry.dir, entry.previousDir])
      .filter((dir): dir is string => dir !== undefined)
  );
