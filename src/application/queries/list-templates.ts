import type { TemplateRepository } from "../../domain/ports/TemplateRepository.js";

export async function listTemplates(templates: TemplateRepository) {
  return templates.findAll();
}
