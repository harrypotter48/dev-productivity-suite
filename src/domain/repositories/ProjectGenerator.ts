import { Project } from "../entities/Project.js";

export interface ProjectGenerator {
  generate(project: Project): Promise<void>;
  validateProject(project: Project): Promise<boolean>;
}
