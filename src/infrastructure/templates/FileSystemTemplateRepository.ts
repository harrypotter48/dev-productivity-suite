import path from "path";
import { fileURLToPath } from "node:url";

import fs from "fs-extra";

import { Template, TemplateMetadata } from "../../domain/entities/Template.js";
import { TemplateRepository } from "../../domain/repositories/TemplateRepository.js";

export class FileSystemTemplateRepository implements TemplateRepository {
  private readonly templatesPath: string;

  constructor(templatesPath?: string) {
    const local = path.join(process.cwd(), "templates");
    this.templatesPath = templatesPath ?? (fs.existsSync(local)
      ? local
      : fileURLToPath(new URL("../../../templates", import.meta.url)));
  }

  async findAll(): Promise<Template[]> {
    try {
      const templateDirs = await fs.readdir(this.templatesPath);
      const templates: Template[] = [];

      for (const dir of templateDirs) {
        const templatePath = path.join(this.templatesPath, dir);
        const stat = await fs.stat(templatePath);

        if (stat.isDirectory()) {
          const template = await this.loadTemplate(dir, templatePath);
          if (template) {
            templates.push(template);
          }
        }
      }

      return templates;
    } catch (error) {
      console.error("Error loading templates:", error);
      return [];
    }
  }

  async findByName(name: string): Promise<Template | null> {
    const templatePath = path.join(this.templatesPath, name);

    try {
      const exists = await fs.pathExists(templatePath);
      if (!exists) {
        return null;
      }

      return await this.loadTemplate(name, templatePath);
    } catch (error) {
      console.error(`Error loading template ${name}:`, error);
      return null;
    }
  }

  async exists(name: string): Promise<boolean> {
    const templatePath = path.join(this.templatesPath, name);
    return await fs.pathExists(templatePath);
  }

  private async loadTemplate(
    name: string,
    templatePath: string
  ): Promise<Template | null> {
    try {
      const metadataPath = path.join(templatePath, "template.json");
      const filesPath = path.join(templatePath, "files");

      // Verificar que existe el archivo de metadata
      const metadataExists = await fs.pathExists(metadataPath);
      if (!metadataExists) {
        console.warn(`Template ${name} missing template.json`);
        return null;
      }

      // Leer metadata
      const metadataContent = await fs.readFile(metadataPath, "utf-8");
      const metadata: TemplateMetadata = JSON.parse(metadataContent);

      // Verificar que existe la carpeta de archivos
      const filesExists = await fs.pathExists(filesPath);
      if (!filesExists) {
        console.warn(`Template ${name} missing files directory`);
        return null;
      }

      return new Template(name, metadata, filesPath);
    } catch (error) {
      console.error(`Error loading template ${name}:`, error);
      return null;
    }
  }
}
