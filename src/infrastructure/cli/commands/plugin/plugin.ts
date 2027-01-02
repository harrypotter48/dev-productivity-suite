// 016: `devbooster plugin …` manages the installed plugins.
// RF-2.H1, RF-3.H1, RF-8.H1, RF-8.E1, RF-9.H1, RF-10.H1, RF-11.H1.
import path from "node:path";

import type { Command } from "commander";

import type {
  RemoteListing,
  RemotePlugin,
} from "../../../../application/queries/list-remote-plugins.js";
import { PluginError, printable } from "../../../../domain/plugins/plugin.js";
import { CORE_NAMES } from "../../core-names.js";

const ignoreBrokenPipe = (stream: NodeJS.WriteStream): void => {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    // RF-19.H1: only the closed pipe is ignored.
    if (error.code !== "EPIPE") throw error;
  });
};

/** Loaded only when `plugin` runs, so the other commands do not pay for it. */
async function attempt(
  action: (
    ports: ReturnType<
      (typeof import("../../../plugins/ports.js"))["pluginPorts"]
    >
  ) => Promise<void>
): Promise<void> {
  // RF-19.H1: a reader that goes away must not end DevBooster and leave a build running.
  for (const stream of [process.stdout, process.stderr])
    ignoreBrokenPipe(stream);
  try {
    const { pluginPorts } = await import("../../../plugins/ports.js");
    await action(pluginPorts());
  } catch (error) {
    if (!(error instanceof PluginError)) throw error;
    process.stderr.write(`devbooster: ${error.message}\n`);
    process.exitCode = error.exitCode;
  }
}

/** A path as it can be pasted into a shell. */
const quoted = (text: string): string => `'${text.split("'").join("'\\''")}'`;

const say = (text: string): void => void process.stdout.write(text + "\n");

const remoteLine = (each: RemotePlugin): string =>
  (each.error !== undefined
    ? ["", "(no válido)", each.folder, each.error]
    : [
        "",
        each.name,
        each.version ?? "sin etiqueta",
        each.installed ? `instalado ${each.installed}` : "no instalado",
        each.folder,
      ]
  ).join("  ");

/** 019: RF-9.H1, RF-9.S1 — every field is there, and no text keeps a control character. */
const sayRemoteJson = ({ repositories, failed }: RemoteListing): void => {
  const clean = (text: string | undefined): string | null =>
    text === undefined ? null : printable(text);
  say(
    JSON.stringify({
      repositories: repositories.map(({ url, plugins }) => ({
        url: printable(url),
        plugins: plugins.map(each => ({
          name: clean(each.name),
          folder: printable(each.folder),
          version: clean(each.version),
          installed: clean(each.installed),
          ...(each.error ? { error: printable(each.error) } : {}),
        })),
      })),
      failed: failed.map(({ url, reason }) => ({
        url: printable(url),
        reason: printable(reason),
      })),
    })
  );
};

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
        origin: string,
        options: { path?: string; ref?: string; link?: boolean }
      ) =>
        attempt(async ports => {
          const { installPlugin } = await import(
            "../../../../application/mutations/install-plugin.js"
          );
          const { name, version } = await installPlugin(ports, {
            origin,
            cwd: process.cwd(),
            path: options.path,
            ref: options.ref,
            link: options.link,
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
    .command("create")
    .description("Crear un plugin nuevo en TypeScript")
    .argument("<nombre>", "Nombre del plugin")
    .requiredOption("--path <carpeta>", "Carpeta que contendrá el plugin")
    .action((name: string, options: { path: string }) =>
      attempt(async () => {
        const { createPlugin } = await import(
          "../../../../application/mutations/create-plugin.js"
        );
        const { FileSystemPluginScaffold } = await import(
          "../../../plugins/FileSystemPluginScaffold.js"
        );
        const folder = await createPlugin(new FileSystemPluginScaffold(), {
          name,
          parent: options.path,
          cwd: process.cwd(),
          core: CORE_NAMES,
        });
        say(
          [
            `Plugin ${name} creado en ${folder}`,
            "Siguientes pasos:",
            `  devbooster plugin test ${quoted(folder)}`,
            `  devbooster plugin install ${quoted(folder)} --link`,
            `  devbooster ${name} hello`,
          ].join("\n")
        );
      })
    );
  plugin
    .command("test")
    .description("Comprobar un plugin sin instalarlo")
    .argument("<carpeta>", "Carpeta del plugin")
    .action((folder: string) =>
      attempt(async ports => {
        const { testPlugin } = await import(
          "../../../../application/queries/test-plugin.js"
        );
        const { name, version } = await testPlugin(
          ports,
          path.resolve(process.cwd(), folder),
          CORE_NAMES
        );
        say(`${name} ${version} cumple el contrato`);
      })
    );
  // 019: RF-9.H1, RF-11.H1
  plugin
    .command("list-remote")
    .description("Listar los plugins que ofrece un repositorio Git")
    .argument("[url]", "URL del repositorio; sin ella, los ya instalados")
    .option("--json", "Escribir un documento JSON")
    .action((url: string | undefined, options: { json?: boolean }) =>
      attempt(async ports => {
        const { listRemotePlugins } = await import(
          "../../../../application/queries/list-remote-plugins.js"
        );
        const { repositories, failed } = await listRemotePlugins(ports, url);
        if (failed.length > 0) process.exitCode = 1;
        if (options.json) return sayRemoteJson({ repositories, failed });
        for (const repository of repositories) {
          say(printable(repository.url));
          if (repository.plugins.length === 0) say("  No hay plugins.");
          for (const each of repository.plugins)
            say(printable(remoteLine(each)));
        }
        for (const each of failed)
          process.stderr.write(
            `devbooster: ${printable(`${each.url}: ${each.reason}`)}\n`
          );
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
