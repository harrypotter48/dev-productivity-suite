// 006: RF-14.H1 (config), RF-16.H1 (explain), RF-18.H1 (test-rules) — commander wiring; each command returns its own exit code (INV-4).
import type { Command } from "commander";

import type { CheckCommandPorts, CheckIO } from "./check/check.js";
import { executeConfig } from "./config/config.js";
import { executeExplain } from "./explain/explain.js";
import { executeTestRules } from "./test-rules/test-rules.js";

const stdio = (): CheckIO => ({
  stdout: text => void process.stdout.write(text),
  stderr: text => void process.stderr.write(text),
});

export function registerDiscoveryCommands(
  program: Command,
  ports: CheckCommandPorts
): void {
  program
    .command("config")
    .description(
      "Mostrar las reglas efectivas de un directorio y la capa de la que viene cada una"
    )
    .argument("[path]", "Directorio dentro del repo (por defecto la raíz)")
    .option("--config <path>", "Archivo de config en lugar del descubrimiento")
    .option("--format <format>", "Formato de salida: text o json", "text")
    .action(
      async (
        path: string | undefined,
        options: { format?: string; config?: string }
      ) => {
        if (!ports.resolveConfig)
          throw new Error("El resolvedor de configs no está disponible");
        process.exitCode = await executeConfig(
          { path, ...options },
          process.cwd(),
          { files: ports.files, resolveConfig: ports.resolveConfig },
          stdio()
        );
      }
    );
  program
    .command("explain")
    .description("Explicar un tipo de regla: descripción, claves y ejemplo")
    .argument("<type>", "Tipo de regla (devbooster list rules)")
    .action((type: string) => {
      process.exitCode = executeExplain(type, stdio());
    });
  program
    .command("test-rules")
    .description("Ejecutar en memoria los casos `tests` de las reglas")
    .option("--config <path>", "Archivo de config en lugar del descubrimiento")
    .option("--format <format>", "Formato de salida: text o json", "text")
    .action(async (options: { format?: string; config?: string }) => {
      if (!ports.resolveConfig || !ports.makeTestPorts)
        throw new Error("El resolvedor de configs no está disponible");
      process.exitCode = await executeTestRules(
        options,
        process.cwd(),
        {
          files: ports.files,
          resolveConfig: ports.resolveConfig,
          makeTestPorts: ports.makeTestPorts,
        },
        stdio()
      );
    });
}
