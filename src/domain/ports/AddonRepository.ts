import type { ProjectAddon } from "../entities/ProjectAddon.js";

export type AddonName = "eslint" | "prettier" | "github-actions";

export interface AddonRepository {
  load(name: AddonName, template: string): Promise<ProjectAddon>;
}
