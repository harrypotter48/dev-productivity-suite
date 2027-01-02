// 016: RF-9 — a plugin installed from Git moves to its highest tagged version, never to a lower one.
// RF-9.H1, RF-9.E1, RF-9.E3, RF-9.F2, RF-9.S1.
import {
  findPlugin,
  PluginError,
} from "../../domain/plugins/plugin.js";
import { highestTag } from "../../domain/plugins/source.js";
import { compareVersions } from "../../domain/rules/version.js";

import { place, type InstallPorts, type Placed } from "./install-plugin.js";

export interface Update {
  from: string;
  /** Absent when nothing changed. */
  to?: string;
  /** The tag of the installed version no longer points at what was installed. */
  movedTag?: string;
}

export const updatePlugin = (
  ports: InstallPorts,
  name: string,
  core: ReadonlySet<string>
): Promise<Update> =>
  ports.operations.run(async stop => {
    const registry = await ports.store.read();
    const entry = findPlugin(registry, name);
    if (!entry) throw new PluginError(`El plugin "${name}" no está instalado`);
    if (entry.kind !== "git")
      throw new PluginError(
        `"${name}" no se instaló desde Git; reinstálalo con devbooster plugin install ${entry.origin}${
          entry.kind === "link" ? " --link" : ""
        }`
      );
    const unchanged: Update = { from: entry.version };
    const bring = async (root: string): Promise<Placed | undefined> => {
      const download = await ports.source.download(entry.origin, root, stop);
      const highest = highestTag(name, await download.tags());
      if (!highest)
        throw new PluginError(`No hay ninguna etiqueta ${name}-vX.Y.Z`);
      const commit = await download.commit(highest.tag);
      if (commit === undefined)
        throw new PluginError(`No existe la referencia "${highest.tag}"`);
      const order = compareVersions(highest.version, entry.version);
      if (order <= 0) {
        // RF-9.S1: only the tag that was installed can have moved.
        if (highest.tag === entry.tag && commit !== entry.commit)
          unchanged.movedTag = highest.tag;
        return undefined;
      }
      await download.checkout(commit);
      return {
        origin: {
          kind: "git",
          origin: entry.origin,
          path: entry.path,
          commit,
          tag: highest.tag,
        },
        name,
      };
    };
    const installed = await place(ports, registry, core, stop, bring);
    return installed ? { ...unchanged, to: installed.version } : unchanged;
  });
