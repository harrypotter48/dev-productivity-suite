// 016: RF-2 and 017: RF-7, RF-9 — what is copied and checked to install a plugin or only to test it.
// RF-7.E1, RF-8.F1, RF-9.E1, RF-9.S1.
import path from "node:path";

import {
  MANIFEST_FILE,
  PluginError,
  type Manifest,
} from "../domain/plugins/plugin.js";
import type { PluginContract } from "../domain/ports/PluginContract.js";
import type { PluginSource } from "../domain/ports/PluginSource.js";

export interface CheckPorts {
  source: PluginSource;
  contract: PluginContract;
}

export async function readManifest(
  ports: CheckPorts,
  folder: string
): Promise<Manifest> {
  return ports.contract.manifest(await ports.source.manifestText(folder));
}

/** What was built must still be the plugin that was asked for, and stay inside its folder. */
export async function checkResult(
  ports: CheckPorts,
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

export async function checkEntry(
  ports: CheckPorts,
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

export async function checkLinks(
  ports: CheckPorts,
  root: string
): Promise<void> {
  const link = await ports.source.linkOutside(root);
  if (link !== undefined)
    throw new PluginError(`El enlace "${link}" sale del plugin`);
}

/**
 * How a plugin in a folder is brought elsewhere: with its repository when it declares a build,
 * which may use it; alone otherwise. `subfolder` is where the plugin ends up.
 */
export async function folderCopy(
  ports: CheckPorts,
  source: string,
  declared: Manifest
): Promise<{
  subfolder: string;
  copy(to: string, stop: AbortSignal): Promise<void>;
}> {
  const repository = declared.build
    ? await ports.source.repositoryRoot(source)
    : undefined;
  return {
    subfolder: repository ? path.relative(repository, source) : "",
    copy: (to, stop) =>
      repository
        ? ports.source.copyRepository(repository, to, stop)
        : ports.source.copyFolder(source, to, stop),
  };
}
