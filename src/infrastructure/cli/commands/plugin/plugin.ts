// 016: `devbooster plugin …` manages the installed plugins.
// RF-2.H1, RF-3.H1, RF-8.H1, RF-8.E1, RF-9.H1, RF-10.H1, RF-11.H1.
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
    .option("--link", "Ejecutar desde la carpeta, sin copiarla")
    .action(
      (
        typed: string,
        options: { path?: string; ref?: string; link?: boolean }
      ) =>
      attempt(async ports => {
        // A space before a URL would make it a folder, and an error would show it.
        const origin = typed.trim();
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
        if (git && options.link)
          throw new PluginError("--link solo vale para una carpeta");
        const { name, version } = await installPlugin(ports, {
          ...(git
            ? { url: origin, path: options.path, ref: options.ref }
            : { folder: path.resolve(origin), link: options.link }),
          core: CORE_NAMES,
        });
        say(`Instalado ${name} ${version}`);
      })
    );
  for (const [command, enabled, description, done] of [
    ["enable", true, "Activar un plugin", "activado"],
    ["disable", false, "Desactivar un plugin", "desactivado"],
  ] as const)
    plugin
      .command(command)
      .description(description)
      .argument("<nombre>", "Nombre del plugin")
      .action((name: string) =>
        attempt(async ports => {
          const { setPluginEnabled } = await import(
            "../../../../application/mutations/manage-plugin.js"
          );
          await setPluginEnabled(ports, name, enabled);
          say(`${name} ${done}`);
        })
      );
  plugin
    .command("remove")
    .description("Eliminar un plugin, conservando su configuración y estado")
    .argument("<nombre>", "Nombre del plugin")
    .action((name: string) =>
      attempt(async ports => {
        const { removePlugin } = await import(
          "../../../../application/mutations/manage-plugin.js"
        );
        const { configDir, stateDir } = await removePlugin(ports, name);
        say(`${name} eliminado. Se conservan ${configDir} y ${stateDir}`);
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
