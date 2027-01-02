// 016: RF-16, RF-17 — what the installed plugins offer, read without running anything of them.
// RF-16.H1, RF-16.F1, RF-17.H1, RF-17.F1, INV-4.
import {
  findPlugin,
  PluginError,
  printable,
} from "../../domain/plugins/plugin.js";

import { loadInstalled, type RunPorts } from "./run-plugin.js";

type Ports = Omit<RunPorts, "runner">;

export async function supportsPlugin(
  ports: Ports,
  name: string
): Promise<boolean> {
  try {
    const entry = findPlugin(await ports.store.read(), name);
    if (!entry) return false;
    await loadInstalled(ports, name, entry);
    return true;
  } catch (error) {
    if (error instanceof PluginError) return false;
    throw error;
  }
}

/** The section of the help; empty without active plugins. */
export async function pluginHelp(
  ports: Ports,
  core: ReadonlySet<string>
): Promise<string> {
  const lines: string[] = [];
  try {
    const { plugins } = await ports.store.read();
    for (const name of Object.keys(plugins).sort()) {
      if (!plugins[name].enabled || core.has(name)) continue;
      try {
        const { manifest } = await loadInstalled(ports, name, plugins[name]);
        lines.push(
          `  ${name} ${manifest.version}`,
          ...manifest.commands.map(
            command =>
              `    ${command.name}  ${printable(command.description)}`
          )
        );
      } catch (error) {
        if (!(error instanceof PluginError)) throw error;
        lines.push(
          `  ${name}: no se puede cargar — ${printable(error.message)}`
        );
      }
    }
  } catch (error) {
    if (!(error instanceof PluginError)) throw error;
    return `\nAviso: ${printable(error.message)}\n`;
  }
  return lines.length > 0 ? `\nPlugins:\n${lines.join("\n")}\n` : "";
}
