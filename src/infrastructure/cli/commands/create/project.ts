import path from "node:path";

import chalk from "chalk";
import type { Command } from "commander";
import fs from "fs-extra";
import yaml from "yaml";

import {
  createProject,
  type ProjectCreationPorts,
} from "../../../../application/mutations/create-project.js";
import { listTemplates } from "../../../../application/queries/list-templates.js";
import type { ProjectConfig } from "../../../../domain/entities/Project.js";
import type { ConfigValidator } from "../../../config/ConfigValidator.js";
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
  interactive: InteractiveConfigService,
  validator: ConfigValidator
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

          let config: ProjectConfig;
          if (options.config) {
            config = await loadConfigFile(options.config);
            if (options.template && config && typeof config === "object") {
              config = { ...config, template: options.template };
            }
          } else {
            const selected = options.template
              ? await ports.templates.findByName(options.template)
              : undefined;
            if (options.template && !selected) {
              throw new Error(`Template '${options.template}' not found`);
            }
            const templates = selected
              ? []
              : await listTemplates(ports.templates);
            config = await interactive.collectProjectConfig(
              templates,
              selected ?? undefined
            );
          }

          const destination = projectName ?? config?.projectName;
          if (typeof destination !== "string" || !destination.trim()) {
            throw new Error("El nombre o destino del proyecto es requerido");
          }
          if (!options.yes && !(await interactive.confirmConfig(config))) {
            console.log(chalk.yellow("Operación cancelada"));
            return;
          }

          const project = await createProject(
            ports,
            config,
            path.resolve(destination)
          );
          console.log(chalk.green(`Proyecto creado en ${project.targetPath}`));
          console.log(
            "Dentro del proyecto, ejecuta npm install y npm run dev."
          );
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
      if (!(await validator.validate(await loadConfigFile(configPath)))) {
        throw new Error(
          `Configuración inválida: ${validator.getValidationErrors().join("; ")}`
        );
      }
      console.log(chalk.green("Configuración válida"));
    });
}

async function loadConfigFile(configPath: string): Promise<ProjectConfig> {
  const fullPath = path.resolve(configPath);
  const extension = path.extname(fullPath).toLowerCase();
  if (![".yaml", ".yml", ".json"].includes(extension)) {
    throw new Error("Formato de archivo no soportado. Use .yaml, .yml o .json");
  }
  const content = await fs.readFile(fullPath, "utf8");
  return extension === ".json" ? JSON.parse(content) : yaml.parse(content);
}
