// 016: RF-10, RF-11 — enable, disable and remove; none of them runs anything of the plugin.
// RF-10.H1, RF-10.F1, RF-11.H1, RF-11.F1.
import {
  findPlugin,
  PluginError,
  type Entry,
  type Registry,
} from "../../domain/plugins/plugin.js";
import type { PluginOperations } from "../../domain/ports/PluginOperations.js";
import type { PluginStore } from "../../domain/ports/PluginStore.js";

import { usedFolders } from "./install-plugin.js";

interface Ports {
  store: PluginStore;
  operations: PluginOperations;
}

const change = <T>(
  ports: Ports,
  name: string,
  apply: (registry: Registry, entry: Entry) => Promise<T>
): Promise<T> =>
  ports.operations.run(async () => {
    const registry = await ports.store.read();
    const entry = findPlugin(registry, name);
    if (!entry) throw new PluginError(`El plugin "${name}" no está instalado`);
    await ports.store.removeUnused(usedFolders(registry));
    return apply(registry, entry);
  });

export const setPluginEnabled = (
  ports: Ports,
  name: string,
  enabled: boolean
): Promise<void> =>
  change(ports, name, async (registry, entry) => {
    entry.enabled = enabled;
    await ports.store.write(registry);
  });

/** Removes its code and its record; its configuration and state stay where it says. */
export const removePlugin = (
  ports: Ports,
  name: string
): Promise<{ configDir: string; stateDir: string }> =>
  change(ports, name, async (registry, entry) => {
    delete registry.plugins[name];
    await ports.store.write(registry);
    // A link has no folder of its own: the author's is never touched.
    for (const folder of [entry.dir, entry.previousDir])
      if (folder !== undefined) await ports.store.removeFolder(folder);
    return ports.store.ownFolders(name);
  });
