// 017: RF-1 to RF-4 — a new plugin, only written: nothing is installed or run.
// RF-2.E1, RF-3.F1, RF-3.S1.
import path from "node:path";

import {
  isPluginName,
  isReservedName,
  PluginError,
} from "../../domain/plugins/plugin.js";
import type { PluginScaffold } from "../../domain/ports/PluginScaffold.js";

export async function createPlugin(
  scaffold: PluginScaffold,
  request: {
    name: string;
    parent: string;
    cwd: string;
    core: ReadonlySet<string>;
  }
): Promise<string> {
  const { name, parent, core } = request;
  if (parent === "") throw new PluginError("--path necesita una carpeta");
  if (!isPluginName(name))
    throw new PluginError(
      `El nombre "${name}" no vale: minúsculas, números y guiones, empezando por letra`
    );
  if (isReservedName(name, core))
    throw new PluginError(`El nombre "${name}" está reservado por DevBooster`);
  const folder = path.resolve(request.cwd, parent, name);
  await scaffold.write(folder, name);
  return folder;
}
