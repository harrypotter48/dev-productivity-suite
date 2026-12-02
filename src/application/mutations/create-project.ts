import { Project, type ProjectConfig } from "../../domain/entities/Project.js";
import type {
  AddonName,
  AddonRepository,
} from "../../domain/ports/AddonRepository.js";
import type { ProjectGenerator } from "../../domain/ports/ProjectGenerator.js";
import type { TemplateRepository } from "../../domain/ports/TemplateRepository.js";

export interface ProjectCreationPorts {
  templates: TemplateRepository;
  generator: ProjectGenerator;
  addons: AddonRepository;
  validateConfig: (config: ProjectConfig) => Promise<boolean>;
}

export async function createProject(
  ports: ProjectCreationPorts,
  config: ProjectConfig,
  targetPath: string
): Promise<Project> {
  if (!(await ports.validateConfig(config))) {
    throw new Error("Invalid project configuration");
  }
  const template = await ports.templates.findByName(config.template);
  if (!template) {
    throw new Error(`Template '${config.template}' not found`);
  }

  const selected: AddonName[] = [];
  const { linting, cicd } = config.sections;
  if (linting.enabled && linting.tools?.includes("eslint"))
    selected.push("eslint");
  if (linting.enabled && linting.tools?.includes("prettier"))
    selected.push("prettier");
  if (cicd.enabled && cicd.provider === "github-actions")
    selected.push("github-actions");

  const addons = await Promise.all(
    selected.map(name => ports.addons.load(name, template.name))
  );
  const project = new Project(config, targetPath);
  await ports.generator.generate(project, template, addons);
  return project;
}
