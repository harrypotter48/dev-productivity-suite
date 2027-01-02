// 016: `devbooster plugin …` manages the installed plugins.
import path from "node:path";

import type { Command } from "commander";

import { PluginError, printable } from "../../../../domain/plugins/plugin.js";
import { CORE_NAMES } from "../../core-names.js";

/** Loaded only when `plugin` runs, so the other commands do not pay for it. */
async function attempt(
  action: (
    ports: ReturnType<
      typeof import("../../../plugins/ports.js")["pluginPorts"]
    >
  ) => Promise<void>
): Promise<void> {
  try {
    const { pluginPorts } = await import("../../../plugins/ports.js");
    await action(pluginPorts());
  } catch (error) {
    if (!(error instanceof PluginError)) throw error;
    process.stderr.write(`devbooster: ${error.message}\n`);
    process.exitCode = error.exitCode;
  }
}

const say = (text: string): void => void process.stdout.write(text + "\n");

export function registerPluginCommands(program: Command): void {
  const plugin = program
    .command("plugin")
    .description("Instalar y gestionar plugins");
  plugin
    .command("install")
    .description("Instalar un plugin desde una carpeta")
    .argument("<origen>", "Carpeta del plugin")
    .action((origin: string) =>
      attempt(async ports => {
        const { installPlugin } = await import(
          "../../../../application/mutations/install-plugin.js"
        );
        const { name, version } = await installPlugin(ports, {
          folder: path.resolve(origin),
          core: CORE_NAMES,
        });
        say(`Instalado ${name} ${version}`);
      })
    );
  plugin
    .command("list")
    .description("Listar los plugins instalados")
    .action(() =>
      attempt(async ({ store }) => {
        const { listPlugins } = await import(
          "../../../../application/queries/list-plugins.js"
        );
        const plugins = await listPlugins(store, CORE_NAMES);
        if (plugins.length === 0) return say("No hay plugins instalados.");
        for (const each of plugins)
          say(
            printable(
              [
                each.name,
                each.version,
                each.enabled ? "activo" : "desactivado",
                each.origin,
                ...(each.commit ? [`commit ${each.commit}`] : []),
                ...(each.shadowed
                  ? ["no se ejecuta: el núcleo ya usa este nombre"]
                  : []),
              ].join("  ")
            )
          );
      })
    );
}
