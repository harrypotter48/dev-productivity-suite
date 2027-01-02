// 019: RF-1 to RF-9 — what Git repositories offer; nothing of them is built, installed or run.
// RF-1.H1, RF-3.H1, RF-4.H1, RF-5.H1, RF-7.H1, INV-1, INV-2.
import { gitTransports } from "../../domain/plugins/limits.js";
import { PluginError, type Entry } from "../../domain/plugins/plugin.js";
import { checkRepositoryUrl, highestTag } from "../../domain/plugins/source.js";
import type { PluginContract } from "../../domain/ports/PluginContract.js";
import type { PluginOperations } from "../../domain/ports/PluginOperations.js";
import type { PluginSource } from "../../domain/ports/PluginSource.js";
import type { PluginStore } from "../../domain/ports/PluginStore.js";

export interface RemotePlugin {
  /** `"."` is the root of the repository. */
  folder: string;
  /** Absent when the manifest is not valid. */
  name?: string;
  /** The highest tagged version. */
  version?: string;
  /** The version installed from this repository and folder. */
  installed?: string;
  error?: string;
}

export interface RemoteListing {
  repositories: { url: string; plugins: RemotePlugin[] }[];
  failed: { url: string; reason: string }[];
}

export interface ListRemotePorts {
  store: PluginStore;
  source: PluginSource;
  contract: PluginContract;
  operations: PluginOperations;
}

/** 128 plus a signal: the user asked to stop, so no other repository is asked. */
const isInterrupt = (error: PluginError): boolean => error.exitCode > 128;

const listRepository = (
  ports: ListRemotePorts,
  url: string,
  installed: Entry[]
): Promise<RemotePlugin[]> =>
  ports.operations.limited(async stop => {
    const plugins = await ports.source.scratch(async root => {
      const download = await ports.source.download(url, root, stop);
      const tags = await download.tags();
      const plugins: RemotePlugin[] = [];
      for (const { folder, link } of await download.manifestFolders()) {
        // 019: RF-2.E1 — what a dependency brings is not offered.
        if (folder.split("/").includes("node_modules")) continue;
        const plugin: RemotePlugin = { folder: folder || "." };
        plugins.push(plugin);
        try {
          if (link) throw new PluginError("El manifiesto es un enlace");
          const { name } = ports.contract.manifest(
            await download.mainManifestText(folder)
          );
          plugin.name = name;
          plugin.version = highestTag(name, tags)?.version;
          plugin.installed = installed.find(
            entry => entry.origin === url && entry.path === folder
          )?.version;
        } catch (error) {
          stop.throwIfAborted();
          if (!(error instanceof PluginError)) throw error;
          plugin.error = error.message;
        }
      }
      return plugins;
    });
    // RF-8.H1: an interruption while the download was being deleted still counts.
    stop.throwIfAborted();
    return plugins;
  });

export async function listRemotePlugins(
  ports: ListRemotePorts,
  url: string | undefined
): Promise<RemoteListing> {
  const asked = url?.trim();
  if (asked !== undefined) checkRepositoryUrl(asked, gitTransports);
  const installed = Object.values((await ports.store.read()).plugins).filter(
    entry => entry.kind === "git"
  );
  const urls =
    asked !== undefined
      ? [asked]
      : [...new Set(installed.map(entry => entry.origin))].sort();
  if (urls.length === 0)
    throw new PluginError(
      "No hay plugins instalados desde Git; indica la URL del repositorio"
    );
  const listing: RemoteListing = { repositories: [], failed: [] };
  for (const each of urls)
    try {
      checkRepositoryUrl(each, gitTransports);
      listing.repositories.push({
        url: each,
        plugins: await listRepository(ports, each, installed),
      });
    } catch (error) {
      if (!(error instanceof PluginError) || isInterrupt(error)) throw error;
      listing.failed.push({ url: each, reason: error.message });
    }
  return listing;
}
