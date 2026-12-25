import type { ProjectAddon } from "../entities/ProjectAddon.js";

export type AddonName = "eslint" | "prettier" | "jest" | "typecheck" | "checks";

export interface AddonRepository {
  load(name: AddonName, template: string): Promise<ProjectAddon>;
}
