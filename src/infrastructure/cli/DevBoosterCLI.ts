import { createRequire } from "node:module";

import { Command, CommanderError } from "commander";

import type { ProjectCreationPorts } from "../../application/mutations/create-project.js";
import type { ConfigValidator } from "../config/ConfigValidator.js";

import {
  registerCheckCommand,
  type CheckCommandPorts,
} from "./commands/check/check.js";
import { registerCreateCommands } from "./commands/create/project.js";
import { registerDiscoveryCommands } from "./commands/discovery.js";
import { registerPluginCommands } from "./commands/plugin/plugin.js";
import { registerRunCommand } from "./commands/run/run.js";
import type { InteractiveConfigService } from "./InteractiveConfigService.js";

const { version } = createRequire(import.meta.url)("../../../package.json") as {
  version: string;
};

export async function runCLI(
  argv: string[],
  ports: ProjectCreationPorts,
  interactive: InteractiveConfigService,
  _validator: ConfigValidator,
  checkPorts: CheckCommandPorts,
  pluginHelp?: () => Promise<string>
): Promise<void> {
  const program = new Command()
    .name("devbooster")
    .description("Crea proyectos, busca referencias y resume cambios de Git")
    .version(version)
    .exitOverride();
  registerCreateCommands(program, ports, interactive);
  registerCheckCommand(program, checkPorts);
  registerDiscoveryCommands(program, checkPorts);
  registerRunCommand(program);
  registerPluginCommands(program);
  // 008: RF-5 — declared only so they show in --help; `main` attends `code context` and `git compact` before commander (RF-6).
  program
    .command("code")
    .description("Buscar referencias en el código")
    .command("context")
    .description("Buscar referencias por archivo")
    .usage("find <symbol> [path]");
  program
    .command("git")
    .description("Consultar Git")
    .command("compact")
    .description("Resumir la salida de Git")
    .usage("<log|diff|status> [args]");
  // 015: declared only so it shows in --help; `main` attends `verify` before commander.
  program
    .command("verify")
    .description(
      "Comprobar tests congelados, traza de ramas o escenarios de una spec"
    )
    .usage("<tests|trace|scenarios> [opciones]");
  // 012: declared only so it shows in --help; `main` attends `brain` before commander.
  program
    .command("brain")
    .description("Buscar y leer las notas del vault")
    .usage("<search|read> [opciones]");
  try {
    await program.parseAsync(argv, { from: "user" });
  } catch (error) {
    if (!(error instanceof CommanderError)) throw error;
    // INV-4: usage errors of `check` are exit 2 (RF-15.F1); every other command keeps commander's code.
    // INV-4: usage errors of check, config, explain and test-rules are exit 2 (RF-15.F1).
    // 010: RF-1.S1. `run` también usa exit 2 para errores de invocación.
    process.exitCode =
      error.exitCode === 0
        ? 0
        : [
              "check",
              "config",
              "explain",
              "test-rules",
              "run",
              "plugin",
            ].includes(argv[0])
          ? 2
          : error.exitCode;
    // 016: RF-16.H1 — after the help of the whole tool, what the installed plugins add.
    const rootHelp =
      argv.length === 0 ||
      (argv.length === 1 && ["--help", "-h", "help"].includes(argv[0]));
    if (rootHelp && pluginHelp) {
      // Without arguments commander writes the help to stderr.
      const stream = argv.length === 0 ? process.stderr : process.stdout;
      stream.write(await pluginHelp());
    }
  }
}
