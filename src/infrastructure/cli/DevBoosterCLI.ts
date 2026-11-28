import { createRequire } from "node:module";
import { Command } from "commander";
import type { ProjectCreationPorts } from "../../application/mutations/create-project.js";
import type { ConfigValidator } from "../config/ConfigValidator.js";
import type { InteractiveConfigService } from "./InteractiveConfigService.js";
import { runContext } from "./commands/code/context.js";
import { runCompact } from "./commands/git/compact.js";
import { registerCreateCommands } from "./commands/create/project.js";

const { version } = createRequire(import.meta.url)("../../../package.json") as { version: string };

export async function runCLI(
  argv: string[],
  ports: ProjectCreationPorts,
  interactive: InteractiveConfigService,
  validator: ConfigValidator
): Promise<void> {
  const program = new Command()
    .name("devbooster")
    .description("Crea proyectos, busca referencias y resume cambios de Git")
    .version(version);
  registerCreateCommands(program, ports, interactive, validator);
  program.command("code").description("Buscar referencias en el código")
    .command("context").description("Buscar referencias por archivo")
    .usage("find <symbol> [path]").action(() => runContext([]));
  program.command("git").description("Consultar Git")
    .command("compact").description("Resumir la salida de Git")
    .usage("<log|diff|status> [args]").action(() => runCompact([]));
  await program.parseAsync(argv, { from: "user" });
}
