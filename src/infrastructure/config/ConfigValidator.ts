import { fileURLToPath } from "node:url";

import Ajv, { type ValidateFunction } from "ajv";
import fs from "fs-extra";

import type { ProjectConfig } from "../../domain/entities/Project.js";

export class ConfigValidator {
  private ajv: Ajv;
  private validateFunction: ValidateFunction;

  constructor() {
    this.ajv = new Ajv({ allErrors: true });
    try {
      const schemaPath = fileURLToPath(
        new URL("../../../booster.schema.json", import.meta.url)
      );
      const schemaContent = fs.readFileSync(schemaPath, "utf-8");
      const schema = JSON.parse(schemaContent);
      this.validateFunction = this.ajv.compile(schema);
    } catch (error) {
      console.error("Error loading schema:", error);
      // Fallback schema for basic validation
      this.validateFunction = this.ajv.compile({
        type: "object",
        properties: {
          projectName: { type: "string" },
          template: { type: "string" },
          sections: { type: "object" },
        },
        required: ["projectName", "template", "sections"],
      });
    }
  }

  async validate(config: ProjectConfig): Promise<boolean> {
    const isValid = this.validateFunction(config);

    if (!isValid) {
      console.error(
        "Configuration validation errors:",
        this.validateFunction.errors
      );
    }

    return isValid;
  }

  getValidationErrors(): string[] {
    if (!this.validateFunction.errors) return [];

    return this.validateFunction.errors.map(error => {
      const path = error.instancePath || "root";
      return `${path}: ${error.message}`;
    });
  }
}
