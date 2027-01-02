// 016: RF-8, RF-7.E3 — what is installed, read from the registry alone.
import type { Entry } from "../../domain/plugins/plugin.js";
import type { PluginStore } from "../../domain/ports/PluginStore.js";

export interface ListedPlugin extends Entry {
  name: string;
  /** The core has a command with its name, which runs instead. */
  shadowed: boolean;
}

export async function listPlugins(
  store: PluginStore,
  core: ReadonlySet<string>
): Promise<ListedPlugin[]> {
  const { plugins } = await store.read();
  return Object.keys(plugins)
    .sort()
    .map(name => ({ ...plugins[name], name, shadowed: core.has(name) }));
}
