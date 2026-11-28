import { Project, ProjectConfig } from "../../domain/entities/Project.js";
import { Template } from "../../domain/entities/Template.js";
import { ProjectGenerator } from "../../domain/repositories/ProjectGenerator.js";
import { TemplateRepository } from "../../domain/repositories/TemplateRepository.js";

import { ConfigValidator } from "./ConfigValidator.js";

export class ProjectCreationService {
  constructor(
    private templateRepository: TemplateRepository,
    private projectGenerator: ProjectGenerator,
    private configValidator: ConfigValidator
  ) {}

  async createProject(
    config: ProjectConfig,
    targetPath: string
  ): Promise<Project> {
    // Validar configuración
    const isValid = await this.configValidator.validate(config);
    if (!isValid) {
      throw new Error("Invalid project configuration");
    }

    // Verificar que la plantilla existe
    const template = await this.templateRepository.findByName(config.template);
    if (!template) {
      throw new Error(`Template '${config.template}' not found`);
    }

    // Crear proyecto
    const project = new Project(config, targetPath);

    // Generar proyecto
    await this.projectGenerator.generate(project);

    return project;
  }

  async getAvailableTemplates(): Promise<Template[]> {
    return await this.templateRepository.findAll();
  }

  async getTemplateByName(name: string): Promise<Template | null> {
    return await this.templateRepository.findByName(name);
  }
}
