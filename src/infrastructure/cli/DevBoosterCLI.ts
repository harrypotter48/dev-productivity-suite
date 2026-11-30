import { createRequire } from "node:module";

import { Command, CommanderError } from "commander";

import type { ProjectCreationPorts } from "../../application/mutations/create-project.js";
import type { ConfigValidator } from "../config/ConfigValidator.js";

import { registerDiscoveryCommands } from "./commands/discovery.js";
import {
  registerCheckCommand,
  type CheckCommandPorts,
} from "./commands/check/check.js";
import { runContext } from "./commands/code/context.js";
import { registerCreateCommands } from "./commands/create/project.js";
import { runCompact } from "./commands/git/compact.js";
import type { InteractiveConfigService } from "./InteractiveConfigService.js";

const { version } = createRequire(import.meta.url)("../../../package.json") as {
  version: string;
};

export async function runCLI(
  argv: string[],
  ports: ProjectCreationPorts,
  interactive: InteractiveConfigService,
  validator: ConfigValidator,
  checkPorts: CheckCommandPorts
): Promise<void> {
  const program = new Command()
    .name("devbooster")
    .description("Crea proyectos, busca referencias y resume cambios de Git")
    .version(version)
    .exitOverride();
  registerCreateCommands(program, ports, interactive, validator);
  registerCheckCommand(program, checkPorts);
  registerDiscoveryCommands(program, checkPorts);
  program
    .command("code")
    .description("Buscar referencias en el código")
    .command("context")
    .description("Buscar referencias por archivo")
    .usage("find <symbol> [path]")
    .action(() => runContext([]));
  program
    .command("git")
    .description("Consultar Git")
    .command("compact")
    .description("Resumir la salida de Git")
    .usage("<log|diff|status> [args]")
    .action(() => runCompact([]));
  try {
    await program.parseAsync(argv, { from: "user" });
  } catch (error) {
    if (!(error instanceof CommanderError)) throw error;
    // INV-4: usage errors of `check` are exit 2 (RF-15.F1); every other command keeps commander's code.
    // INV-4: usage errors of check, config, explain and test-rules are exit 2 (RF-15.F1).
    process.exitCode =
      error.exitCode === 0
        ? 0
        : ["check", "config", "explain", "test-rules"].includes(argv[0])
          ? 2
          : error.exitCode;
  }
}
