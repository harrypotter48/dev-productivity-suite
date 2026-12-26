import type { Project } from "../entities/Project.js";
import type { ProjectAddon } from "../entities/ProjectAddon.js";
import type { Template } from "../entities/Template.js";

/** Removes what the generation created; returns what could not be removed. */
export type UndoGeneration = () => Promise<string[]>;

export interface ProjectGenerator {
  /** The version it writes in the configuration of a project that pins one. */
  readonly toolVersion?: string;
  generate(
    project: Project,
    template: Template,
    addons: readonly ProjectAddon[],
    signal?: AbortSignal,
    pinVersion?: boolean
  ): Promise<UndoGeneration>;
}
