import type { Template } from "../entities/Template.js";

export interface TemplateRepository {
  findAll(): Promise<Template[]>;
  findByName(name: string): Promise<Template | null>;
}
