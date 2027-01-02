// 016: RF-12, RF-13, RF-14 — runs one command of an installed plugin.
import path from "node:path";

import { commandSeconds, outputBytes } from "../../domain/plugins/limits.js";
import {
  MANIFEST_FILE,
  PluginError,
  PROTOCOL,
  printable,
  type Entry,
  type Manifest,
  type PluginResponse,
} from "../../domain/plugins/plugin.js";
import type { PluginContract } from "../../domain/ports/PluginContract.js";
import type { PluginRunner } from "../../domain/ports/PluginRunner.js";
import type { PluginSource } from "../../domain/ports/PluginSource.js";
import type { PluginStore } from "../../domain/ports/PluginStore.js";

export interface RunPorts {
  store: PluginStore;
  source: PluginSource;
  contract: PluginContract;
  runner: PluginRunner;
}

export interface Installed {
  name: string;
  manifest: Manifest;
  /** Folder of the plugin. */
  folder: string;
  /** Nothing of it may be outside this one. */
  root: string;
}

/** The manifest an installed plugin has now, checked again before anything of it runs. */
export async function loadInstalled(
  ports: Omit<RunPorts, "runner">,
  name: string,
  entry: Entry
): Promise<Installed> {
  if (!entry.enabled)
    throw new PluginError(
      `El plugin "${name}" está desactivado; actívalo con devbooster plugin enable ${name}`
    );
  const linked = entry.kind === "link";
  // RF-13.F2, RF-3.H1: a link is judged by the manifest it has now, not by the one it had.
  if (!linked && entry.protocol !== PROTOCOL)
    throw outdated(name, entry.protocol);
  const root = linked ? entry.origin : ports.store.folder(entry.dir ?? "");
  const folder = linked ? root : path.join(root, entry.path);
  if ((await ports.source.folder(folder)) === undefined)
    throw new PluginError(`El plugin "${name}" ya no está en ${folder}`, 1);
  const manifest = ports.contract.manifest(
    await ports.source.manifestText(folder)
  );
  if (manifest.name !== name)
    throw new PluginError(
      `El plugin "${name}" ahora se llama "${manifest.name}" en ${MANIFEST_FILE}; reinstálalo`
    );
  return {
    name,
    manifest,
    folder,
    root: linked
      ? ((await ports.source.repositoryRoot(folder)) ?? folder)
      : root,
  };
}

const outdated = (name: string, protocol: number): PluginError =>
  new PluginError(
    `El plugin "${name}" usa el protocolo ${protocol}, que esta versión no admite; actualízalo`
  );

export const describeCommands = ({ name, manifest }: Installed): string =>
  [
    `${name} ${manifest.version} — devbooster ${name} <comando> [argumentos]`,
    "",
    ...manifest.commands.map(
      command => `  ${command.name}  ${printable(command.description)}`
    ),
    "",
  ].join("\n");

export async function runPlugin(
  ports: RunPorts,
  plugin: Installed,
  command: string,
  args: string[],
  cwd: string
): Promise<PluginResponse> {
  const { name, manifest, folder, root } = plugin;
  const declared = manifest.commands.find(each => each.name === command);
  if (!declared)
    throw new PluginError(
      `"${command}" no es un comando de "${name}"\n${describeCommands(plugin)}`
    );
  const entry = path.join(folder, manifest.entry);
  const found = await ports.source.entry(root, entry);
  if (found !== "ok")
    throw new PluginError(
      found === "missing"
        ? `El plugin "${name}" no arranca: falta ${entry}`
        : `La entrada de "${name}" sale de la carpeta del plugin`,
      found === "missing" ? 1 : 2
    );
  // RF-15.E1: a manifest may only ask for more time.
  const seconds = Math.max(commandSeconds, declared.timeoutSeconds ?? 0);
  const result = await ports.runner.run(
    entry,
    {
      protocol: PROTOCOL,
      command,
      args,
      cwd,
      ...(await ports.store.ownFolders(name)),
    },
    seconds
  );
  const failed = (cause: string) =>
    new PluginError(`El plugin "${name}" ${cause}`, 1);
  const { stopped } = result;
  if (stopped?.by === "user")
    throw new PluginError(
      `El plugin "${name}" se interrumpió por ${stopped.signal}`,
      stopped.code
    );
  if (stopped)
    throw failed(
      stopped.by === "time"
        ? `superó el límite de ${seconds} s y se detuvo`
        : `superó el límite de ${outputBytes / (1024 * 1024)} MB de salida y se detuvo`
    );
  if (result.startError) throw failed(`no arranca: ${result.startError}`);
  if (result.signal) throw failed(`murió por la señal ${result.signal}`);
  if (result.status !== 0)
    throw failed(`terminó con el código ${result.status}`);
  const response = ports.contract.response(result.stdout);
  if (!response) throw failed("respondió algo que no cumple el protocolo");
  return response;
}
