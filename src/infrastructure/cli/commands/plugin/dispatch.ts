// 016: RF-12 — `devbooster <plugin> <command>`, attended by `main` before commander.
import {
  pluginHelp,
  supportsPlugin,
} from "../../../../application/queries/describe-plugins.js";
import {
  describeCommands,
  loadInstalled,
  runPlugin,
} from "../../../../application/queries/run-plugin.js";
import { findPlugin, PluginError } from "../../../../domain/plugins/plugin.js";
import { pluginPorts } from "../../../plugins/ports.js";
import { CORE_NAMES } from "../../core-names.js";

const ignoreBrokenPipe = (stream: NodeJS.WriteStream): void => {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") throw error;
  });
};

/** Without a folder for their data there are no plugins. */
function availablePorts(): ReturnType<typeof pluginPorts> | undefined {
  try {
    return pluginPorts();
  } catch (error) {
    if (!(error instanceof PluginError)) throw error;
    return undefined;
  }
}

export async function supportsInstalledPlugin(name: string): Promise<boolean> {
  const ports = availablePorts();
  return ports !== undefined && supportsPlugin(ports, name);
}

/** The section of the help that names the installed plugins. */
export async function installedPluginHelp(): Promise<string> {
  const ports = availablePorts();
  return ports ? pluginHelp(ports, CORE_NAMES) : "";
}

/** The exit code, or `undefined` when `args` does not name an installed plugin. */
export async function dispatchPlugin(
  args: string[]
): Promise<number | undefined> {
  const [name, ...rest] = args;
  const ports = availablePorts();
  if (!ports) return undefined;
  try {
    const entry = findPlugin(await ports.store.read(), name);
    if (!entry) return undefined;
    ignoreBrokenPipe(process.stdout);
    ignoreBrokenPipe(process.stderr);
    const plugin = await loadInstalled(ports, name, entry);
    const [command, ...own] = rest;
    // RF-12.E4: asking for nothing shows what there is.
    if (command === undefined || command === "--help") {
      process.stdout.write(describeCommands(plugin));
      return command === undefined ? 2 : 0;
    }
    const response = await runPlugin(
      ports,
      plugin,
      command,
      own,
      process.cwd()
    );
    process.stdout.write(response.output);
    return response.exitCode;
  } catch (error) {
    if (!(error instanceof PluginError)) throw error;
    process.stderr.write(`devbooster: ${error.message}\n`);
    return error.exitCode;
  }
}
