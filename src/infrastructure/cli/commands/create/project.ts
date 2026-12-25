import path from "node:path";

import chalk from "chalk";
import type { Command } from "commander";
import fs from "fs-extra";
import yaml from "yaml";

import {
  createProject,
  readProjectConfig,
  type ProjectCreationPorts,
} from "../../../../application/mutations/create-project.js";
import { listTemplates } from "../../../../application/queries/list-templates.js";
import type { ProjectConfig } from "../../../../domain/entities/Project.js";
import type { Template } from "../../../../domain/entities/Template.js";
import { isValidProjectName } from "../../../../domain/project/name.js";
import { nextSteps } from "../../../../domain/project/next-steps.js";
import { templateError } from "../../../../domain/project/options.js";
import type { InteractiveConfigService } from "../../InteractiveConfigService.js";

interface CreateOptions {
  config?: string;
  template?: string;
  yes?: boolean;
  listTemplates?: boolean;
}

export function registerCreateCommands(
  program: Command,
  ports: ProjectCreationPorts,
  interactive: InteractiveConfigService
): void {
  const printTemplates = async () => {
    for (const template of await listTemplates(ports.templates)) {
      console.log(`${template.name}	${template.description}`);
    }
  };

  const configureCreate = (command: Command) =>
    command
      .argument("[project-name]", "Nombre o destino del proyecto")
      .option("-c, --config <path>", "Configuración YAML/JSON")
      .option("-t, --template <name>", "Plantilla base")
      .option("-y, --yes", "Usar --config sin preguntas")
      .option("--list-templates", "Listar plantillas base")
      .action(
        async (projectName: string | undefined, options: CreateOptions) => {
          if (options.listTemplates) return printTemplates();
          if (options.yes && !options.config) {
            throw new Error("--yes requiere un archivo --config YAML o JSON");
          }

          let raw: unknown;
          if (options.config) {
            raw = await loadConfigFile(options.config);
            // RF-2.H1: the flag wins over the file and is validated with it.
            if (options.template && raw && typeof raw === "object") {
              raw = { ...raw, template: options.template };
            }
          } else {
            let selected: Template | undefined;
            if (options.template) {
              // RF-2.H1, RF-1.F1: reject the template before asking any question.
              const wrong = templateError(options.template);
              if (wrong) throw new Error(wrong);
              selected =
                (await ports.templates.findByName(options.template)) ??
                undefined;
            }
            const templates = selected
              ? []
              : await listTemplates(ports.templates);
            raw = await interactive.collectProjectConfig(
              templates,
              selected,
              !projectName
            );
          }

          const config = await readProjectConfig(ports, raw);
          // RF-12: the argument rules; the name in the file is only used without it.
          const destination = projectName ?? config.projectName;
          // RF-12.F1: neither argument nor name.
          if (!destination.trim()) {
            throw new Error("El nombre o destino del proyecto es requerido");
          }
          // RF-14.F1: the name in the file is checked before resolving it as a path.
          if (!projectName && !isValidProjectName(destination)) {
            throw new Error(
              `Nombre de proyecto no válido: ${JSON.stringify(destination)}`
            );
          }
          const target = path.resolve(destination);
          // RF-8.F1: rejecting the summary writes nothing.
          if (
            !options.yes &&
            !(await interactive.confirm(summary(config, target)))
          ) {
            console.log(chalk.yellow("Operación cancelada"));
            return;
          }

          const controller = new AbortController();
          const abort = () => controller.abort();
          process.on("SIGINT", abort);
          process.on("SIGTERM", abort);
          try {
            const { project, notices } = await createProject(
              ports,
              config,
              target,
              controller.signal
            );
            console.log(
              chalk.green(`Proyecto creado en ${project.targetPath}`)
            );
            for (const notice of notices) console.log(chalk.yellow(notice));
            console.log(nextSteps(project.targetPath).join("\n"));
          } finally {
            process.off("SIGINT", abort);
            process.off("SIGTERM", abort);
          }
        }
      );

  const create = program.command("create").description("Crear proyectos");
  configureCreate(
    create
      .command("project")
      .description("Generar un proyecto desde una plantilla")
  );
  configureCreate(program.command("init", { hidden: true }));
  program.command("list", { hidden: true }).action(printTemplates);
  program
    .command("validate", { hidden: true })
    .argument("<config-path>")
    .action(async (configPath: string) => {
      await readProjectConfig(ports, await loadConfigFile(configPath));
      console.log(chalk.green("Configuración válida"));
    });
}

function summary(config: ProjectConfig, target: string): string[] {
  const { sections } = config;
  // RF-8.H1: the summary shows which options are on.
  const mark = (value?: boolean) => (value ? "✅" : "❌");
  return [
    `Destino: ${target}`,
    `Plantilla: ${config.template}`,
    `  ESLint: ${mark(sections.linting.tools?.includes("eslint"))}`,
    `  Prettier: ${mark(sections.linting.tools?.includes("prettier"))}`,
    `  Jest: ${mark(sections.testing.enabled)}`,
    `  Typecheck: ${mark(sections.typecheck?.enabled)}`,
    `  Checks de DevBooster: ${mark(sections.checks?.enabled)}`,
    `  Git: ${mark(sections.git.init)}`,
  ];
}

async function loadConfigFile(configPath: string): Promise<unknown> {
  const fullPath = path.resolve(configPath);
  const extension = path.extname(fullPath).toLowerCase();
  if (![".yaml", ".yml", ".json"].includes(extension)) {
    throw new Error("Formato de archivo no soportado. Use .yaml, .yml o .json");
  }
  const content = await fs.readFile(fullPath, "utf8");
  return extension === ".json" ? JSON.parse(content) : yaml.parse(content);
}
