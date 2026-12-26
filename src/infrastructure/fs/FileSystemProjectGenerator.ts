import { createRequire } from "node:module";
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

const { version } = createRequire(import.meta.url)("../../../package.json") as {
  version: string;
};

export class FileSystemProjectGenerator implements ProjectGenerator {
  readonly toolVersion = version;

  async generate(
    project: Project,
    template: Template,
    addons: readonly ProjectAddon[],
    signal?: AbortSignal,
    pinVersion = true
  ): Promise<UndoGeneration> {
    const target = path.resolve(project.targetPath);
    await this.validateDestination(target);
    const files = await planProjectFiles(
      template,
      project.config,
      project.name,
      addons,
      // RF-10.H1, RF-16.H1: a nested project does not pin.
      pinVersion ? this.toolVersion : undefined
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
