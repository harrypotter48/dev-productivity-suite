// 017: RF-7 to RF-10 — builds and checks a plugin in a scratch folder; nothing else changes.
// RF-7.F1, RF-8.S1, RF-9.F1, RF-9.S1.
import path from "node:path";

import { isReservedName, PluginError } from "../../domain/plugins/plugin.js";
import type { PluginBuilder } from "../../domain/ports/PluginBuilder.js";
import type { PluginOperations } from "../../domain/ports/PluginOperations.js";
import {
  checkLinks,
  checkResult,
  folderCopy,
  readManifest,
  type CheckPorts,
} from "../plugin-checks.js";

export interface TestPorts extends CheckPorts {
  builder: PluginBuilder;
  operations: PluginOperations;
}

export const testPlugin = (
  ports: TestPorts,
  folder: string,
  core: ReadonlySet<string>
): Promise<{ name: string; version: string }> =>
  ports.operations.limited(async stop => {
    const source = await ports.source.folder(folder);
    if (source === undefined)
      throw new PluginError(`No hay ninguna carpeta en ${folder}`);
    const declared = await readManifest(ports, source);
    // It could not be installed.
    if (isReservedName(declared.name, core))
      throw new PluginError(
        `El nombre "${declared.name}" está reservado por DevBooster`
      );
    const { subfolder, copy } = await folderCopy(ports, source, declared);
    return ports.source.scratch(async root => {
      await copy(root, stop);
      stop.throwIfAborted();
      // RF-9: from here on, what is wrong is that the plugin does not comply.
      const complies = async <T>(check: () => Promise<T>): Promise<T> => {
        try {
          return await check();
        } catch (error) {
          if (!(error instanceof PluginError)) throw error;
          throw new PluginError(error.message, 1);
        }
      };
      await complies(() => checkLinks(ports, root));
      if (declared.build)
        await ports.builder.build(
          declared.build,
          path.join(root, subfolder),
          stop
        );
      const { name, version } = await complies(() =>
        checkResult(ports, root, subfolder, declared.name)
      );
      return { name, version };
    });
  });
