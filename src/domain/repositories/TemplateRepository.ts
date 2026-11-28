import { Template } from "../entities/Template.js";

export interface TemplateRepository {
  findAll(): Promise<Template[]>;
  findByName(name: string): Promise<Template | null>;
  exists(name: string): Promise<boolean>;
}
