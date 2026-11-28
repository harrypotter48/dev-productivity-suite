import path from "path";

import chalk from "chalk";
import { Command } from "commander";
import fs from "fs-extra";
import yaml from "yaml";

import { ConfigValidator } from "../../application/services/ConfigValidator.js";
import { InteractiveConfigService } from "../../application/services/InteractiveConfigService.js";
import { ProjectCreationService } from "../../application/services/ProjectCreationService.js";
import { ProjectConfig } from "../../domain/entities/Project.js";
import { FileSystemProjectGenerator } from "../fs/FileSystemProjectGenerator.js";
import { FileSystemTemplateRepository } from "../templates/FileSystemTemplateRepository.js";

export class DevBoosterCLI {
  private program: Command;
  private projectCreationService!: ProjectCreationService;
  private interactiveConfigService!: InteractiveConfigService;
  private configValidator!: ConfigValidator;

  constructor() {
    this.program = new Command();
    this.setupServices();
    this.setupCommands();
  }

  private setupServices(): void {
    const templateRepository = new FileSystemTemplateRepository();
    const projectGenerator = new FileSystemProjectGenerator(templateRepository);
    this.configValidator = new ConfigValidator();

    this.projectCreationService = new ProjectCreationService(
      templateRepository,
      projectGenerator,
      this.configValidator
    );

    this.interactiveConfigService = new InteractiveConfigService();
  }

  private setupCommands(): void {
    this.program
      .name("devbooster")
      .description(
        "CLI para crear proyectos a partir de plantillas con configuraciones opcionales"
      )
      .version("1.0.0");

    this.program
      .command("init")
      .description("Inicializar un nuevo proyecto")
      .argument("[project-name]", "Nombre del proyecto")
      .option("-c, --config <path>", "Archivo de configuración YAML/JSON")
      .option("-t, --template <name>", "Plantilla a usar")
      .action(async (projectName, options) => {
        await this.handleInit(projectName, options);
      });

    this.program
      .command("list")
      .description("Listar plantillas disponibles")
      .action(async () => {
        await this.handleList();
      });

    this.program
      .command("validate")
      .description("Validar archivo de configuración")
      .argument("<config-path>", "Ruta al archivo de configuración")
      .action(async configPath => {
        await this.handleValidate(configPath);
      });
  }

  private async handleInit(
    projectName?: string,
    options?: { config?: string }
  ): Promise<void> {
    try {
      const config = options?.config
        ? await this.loadConfigFile(options.config)
        : await this.interactiveConfigService.collectProjectConfig(
            await this.projectCreationService.getAvailableTemplates()
          );
      const targetPath = path.resolve(projectName ?? config.projectName);

      const confirmed =
        await this.interactiveConfigService.confirmConfig(config);
      if (!confirmed) {
        console.log(chalk.yellow("❌ Operación cancelada"));
        return;
      }

      // Crear proyecto
      await this.projectCreationService.createProject(config, targetPath);

      console.log(chalk.green("\n🎉 ¡Proyecto creado exitosamente!"));
      console.log(chalk.blue(`📁 Ubicación: ${targetPath}`));
      console.log(chalk.blue("📖 Próximos pasos:"));
      console.log(chalk.blue(`   cd ${path.basename(targetPath)}`));
      console.log(chalk.blue("   npm install"));
      console.log(chalk.blue("   npm run dev"));
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.error(chalk.red("❌ Error:"), errorMessage);
      process.exit(1);
    }
  }

  private async handleList(): Promise<void> {
    try {
      const templates =
        await this.projectCreationService.getAvailableTemplates();

      if (templates.length === 0) {
        console.log(chalk.yellow("No se encontraron plantillas disponibles"));
        return;
      }

      console.log(chalk.blue("\n📦 Plantillas disponibles:\n"));

      templates.forEach(template => {
        console.log(chalk.green(`  ${template.name}`));
        console.log(chalk.gray(`    ${template.description}`));
        console.log(
          chalk.blue(`    Tecnologías: ${template.technologies.join(", ")}`)
        );
        console.log("");
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.error(chalk.red("❌ Error:"), errorMessage);
      process.exit(1);
    }
  }

  private async handleValidate(configPath: string): Promise<void> {
    try {
      const config = await this.loadConfigFile(configPath);
      const isValid = await this.configValidator.validate(config);

      if (isValid) {
        console.log(chalk.green("✅ Configuración válida"));
      } else {
        console.log(chalk.red("❌ Configuración inválida"));
        const errors = this.configValidator.getValidationErrors();
        errors.forEach(error => console.log(chalk.red(`  - ${error}`)));
        process.exit(1);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.error(chalk.red("❌ Error:"), errorMessage);
      process.exit(1);
    }
  }

  private async loadConfigFile(configPath: string): Promise<ProjectConfig> {
    try {
      const fullPath = path.resolve(configPath);
      const exists = await fs.pathExists(fullPath);

      if (!exists) {
        throw new Error(
          `Archivo de configuración no encontrado: ${configPath}`
        );
      }

      const content = await fs.readFile(fullPath, "utf-8");
      const extension = path.extname(fullPath).toLowerCase();

      if (extension === ".yaml" || extension === ".yml") {
        return yaml.parse(content);
      } else if (extension === ".json") {
        return JSON.parse(content);
      } else {
        throw new Error(
          "Formato de archivo no soportado. Use .yaml, .yml o .json"
        );
      }
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(
          `Error al parsear archivo de configuración: ${error.message}`
        );
      }
      throw error;
    }
  }

  async run(): Promise<void> {
    await this.program.parseAsync();
  }
}
