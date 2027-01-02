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
    .description("Instalar un plugin desde una carpeta o un repositorio Git")
    .argument("<origen>", "Carpeta del plugin o URL del repositorio")
    .option("--path <subcarpeta>", "Subcarpeta del plugin en el repositorio")
    .option("--ref <referencia>", "Etiqueta, rama o commit del repositorio")
    .action((origin: string, options: { path?: string; ref?: string }) =>
      attempt(async ports => {
        const { installPlugin } = await import(
          "../../../../application/mutations/install-plugin.js"
        );
        const { isGitSource } = await import(
          "../../../../domain/plugins/source.js"
        );
        const git = isGitSource(origin);
        if (!git && (options.path !== undefined || options.ref !== undefined))
          throw new PluginError(
            "--path y --ref solo valen para un repositorio Git"
          );
        const { name, version } = await installPlugin(ports, {
          ...(git
            ? { url: origin, ...options }
            : { folder: path.resolve(origin) }),
          core: CORE_NAMES,
        });
        say(`Instalado ${name} ${version}`);
      })
    );
  plugin
    .command("update")
    .description("Actualizar un plugin instalado desde Git")
    .argument("<nombre>", "Nombre del plugin")
    .action((name: string) =>
      attempt(async ports => {
        const { updatePlugin } = await import(
          "../../../../application/mutations/update-plugin.js"
        );
        const { from, to, movedTag } = await updatePlugin(
          ports,
          name,
          CORE_NAMES
        );
        if (to) return say(`${name}: ${from} → ${to}`);
        if (movedTag)
          say(
            `Aviso: la etiqueta ${movedTag} apunta ahora a otro commit; no se instala.`
          );
        say(`${name} sigue en ${from}: no hay una versión más alta.`);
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
