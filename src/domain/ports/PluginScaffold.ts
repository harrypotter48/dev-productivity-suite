export interface PluginScaffold {
  /** Writes a new plugin in `folder`, which must be missing or empty; nothing else changes. */
  write(folder: string, name: string): Promise<void>;
}
