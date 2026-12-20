import type { Command } from "commander";

import { runTest } from "../../../../application/queries/run-test.js";
import { loadRunCommand } from "../../../config/load-run-config.js";
import { ProcessTaskRunner } from "../../../run/ProcessTaskRunner.js";

// 010: RF-1.H1, RF-1.E1 y RF-1.S1. Solo se ejecuta una tarea explícitamente declarada.
export function registerRunCommand(program: Command): void {
  program
    .command("run")
    .description("Ejecutar una tarea configurada y resumir su resultado")
    .usage("<tarea> [-- argumentos...]")
    .argument("<tarea>")
    .argument("[argumentos...]")
    .action(async (task: string, args: string[]) => {
      if (task !== "test") {
        process.stderr.write(`Tarea desconocida: ${task}. Usa devbooster run test.\n`);
        process.exitCode = 2;
        return;
      }
      const cwd = process.cwd();
      let command: [string, ...string[]];
      try {
        command = await loadRunCommand(cwd);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 2;
        return;
      }
      const result = await runTest(new ProcessTaskRunner(), cwd, [...command, ...args]);
      process.exitCode = result.code;
      const stream = result.code === 0 ? process.stdout : process.stderr;
      stream.write(result.text);
    });
}
