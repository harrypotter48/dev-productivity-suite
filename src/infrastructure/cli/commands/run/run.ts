import type { Command } from "commander";

import { runTask } from "../../../../application/queries/run-task.js";
import { runTasks } from "../../../../domain/ports/TaskRunner.js";
import { loadRunCommand } from "../../../config/load-run-config.js";
import { ProcessTaskRunner } from "../../../run/ProcessTaskRunner.js";

// 010: RF-1.H1, RF-1.E1, RF-1.S1. 011: RF-1.H1, RF-1.F2.
export function registerRunCommand(program: Command): void {
  program
    .command("run")
    .description("Ejecutar una tarea configurada y resumir su resultado")
    .usage("<tarea> [-- argumentos...]")
    .argument("<tarea>")
    .argument("[argumentos...]")
    .action(async (requestedTask: string, args: string[]) => {
      // 011: RF-1.F2. Valida el nombre de tarea antes de cargar el YAML.
      const task = runTasks.find(name => name === requestedTask);
      if (!task) {
        process.stderr.write(
          `Tarea desconocida: ${requestedTask}. Tareas válidas: ${runTasks.join(", ")}.\n`
        );
        process.exitCode = 2;
        return;
      }
      const cwd = process.cwd();
      let command: [string, ...string[]];
      try {
        command = await loadRunCommand(cwd, task);
      } catch (error) {
        process.stderr.write(
          `${error instanceof Error ? error.message : String(error)}\n`
        );
        process.exitCode = 2;
        return;
      }
      const result = await runTask(new ProcessTaskRunner(), task, cwd, [
        ...command,
        ...args,
      ]);
      process.exitCode = result.code;
      const stream = result.code === 0 ? process.stdout : process.stderr;
      stream.write(result.text);
    });
}
