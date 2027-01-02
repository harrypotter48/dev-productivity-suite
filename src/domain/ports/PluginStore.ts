import type { Registry } from "../plugins/plugin.js";

export interface PluginStore {
  /** The installed plugins; an unreadable registry is a `PluginError`. */
  read(): Promise<Registry>;
  write(registry: Registry): Promise<void>;
  /** A new installation folder, by name. */
  newFolder(): Promise<string>;
  folder(id: string): string;
  removeFolder(id: string): Promise<void>;
  /** Removes the installation folders that are not in `keep`. */
  removeUnused(keep: ReadonlySet<string>): Promise<void>;
  /** The configuration and state folders of a plugin, created. */
  ownFolders(name: string): Promise<{ configDir: string; stateDir: string }>;
}
