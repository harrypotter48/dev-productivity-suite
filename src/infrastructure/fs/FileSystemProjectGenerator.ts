import path from "node:path";

import fs from "fs-extra";

import type { Project } from "../../domain/entities/Project.js";
import type { ProjectAddon } from "../../domain/entities/ProjectAddon.js";
import type { Template } from "../../domain/entities/Template.js";
import type {
  ProjectGenerator,
  UndoGeneration,
} from "../../domain/ports/ProjectGenerator.js";

import { planProjectFiles } from "./plan-project-files.js";
import { writeProjectFiles } from "./write-project-files.js";

export class FileSystemProjectGenerator implements ProjectGenerator {
  async generate(
    project: Project,
    template: Template,
    addons: readonly ProjectAddon[],
    signal?: AbortSignal
  ): Promise<UndoGeneration> {
    const target = path.resolve(project.targetPath);
    await this.validateDestination(target);
    const files = await planProjectFiles(
      template,
      project.config,
      project.name,
      addons
    );
    await this.validateDestination(target);
    return writeProjectFiles(target, files, { signal });
  }

  private async validateDestination(target: string): Promise<void> {
    const entry = await fs
      .lstat(target)
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return undefined;
        throw error;
      });
    if (
      entry &&
      (!entry.isDirectory() || (await fs.readdir(target)).length > 0)
    ) {
      throw new Error(
        `Invalid project destination: ${target} debe ser un directorio vacío o inexistente`
      );
    }
  }
}
