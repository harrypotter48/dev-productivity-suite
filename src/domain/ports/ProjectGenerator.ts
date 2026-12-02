import type { Project } from "../entities/Project.js";
import type { ProjectAddon } from "../entities/ProjectAddon.js";
import type { Template } from "../entities/Template.js";

export interface ProjectGenerator {
  generate(
    project: Project,
    template: Template,
    addons: readonly ProjectAddon[]
  ): Promise<void>;
}
