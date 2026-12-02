import prompts from "prompts";

import type { ProjectConfig } from "../../domain/entities/Project.js";
import type { Template } from "../../domain/entities/Template.js";

export class InteractiveConfigService {
  async collectProjectConfig(
    templates: Template[],
    selected?: Template
  ): Promise<ProjectConfig> {
    console.log("🚀 DevBooster - Configuración Interactiva\n");

    // Seleccionar plantilla
    const templateResponse = selected
      ? { template: selected.name }
      : await prompts({
          type: "select",
          name: "template",
          message: "Selecciona una plantilla:",
          choices: templates.map(t => ({
            title: `${t.name} - ${t.description}`,
            value: t.name,
            description: `Tecnologías: ${t.technologies.join(", ")}`,
          })),
        });

    if (!templateResponse.template) {
      throw new Error("No se seleccionó ninguna plantilla");
    }

    const defaults = (
      selected ??
      templates.find(template => template.name === templateResponse.template)
    )?.defaultConfig;

    // Nombre del proyecto
    const nameResponse = await prompts({
      type: "text",
      name: "projectName",
      message: "Nombre del proyecto:",
      validate: (value: string) => {
        if (!value || value.trim().length === 0) {
          return "El nombre del proyecto es requerido";
        }
        if (!/^[a-zA-Z0-9-_]+$/.test(value)) {
          return "Solo se permiten letras, números, guiones y guiones bajos";
        }
        return true;
      },
    });

    if (!nameResponse.projectName) {
      throw new Error("No se proporcionó un nombre de proyecto");
    }

    // Configuración de CI/CD
    const cicdResponse = await prompts({
      type: "confirm",
      name: "cicdEnabled",
      message: "¿Habilitar CI/CD?",
      initial: defaults?.cicd.enabled ?? true,
    });

    let cicdConfig: ProjectConfig["sections"]["cicd"] = {
      enabled: cicdResponse.cicdEnabled || false,
    };

    if (cicdResponse.cicdEnabled) {
      const cicdDetails = await prompts([
        {
          type: "select",
          name: "provider",
          message: "Proveedor de CI/CD:",
          choices: [{ title: "GitHub Actions", value: "github-actions" }],
        },
        {
          type: "confirm",
          name: "deployOnPush",
          message: "¿Desplegar automáticamente en push?",
          initial: true,
        },
      ]);
      cicdConfig = {
        ...cicdConfig,
        provider:
          cicdDetails.provider as ProjectConfig["sections"]["cicd"]["provider"],
        deployOnPush: cicdDetails.deployOnPush,
      };
    }

    // Configuración de Linting
    const lintingResponse = await prompts({
      type: "confirm",
      name: "lintingEnabled",
      message: "¿Habilitar linting?",
      initial: defaults?.linting.enabled ?? true,
    });

    let lintingConfig: ProjectConfig["sections"]["linting"] = {
      enabled: lintingResponse.lintingEnabled || false,
    };

    if (lintingResponse.lintingEnabled) {
      const lintingDetails = await prompts({
        type: "multiselect",
        name: "tools",
        message: "Herramientas de linting:",
        choices: [
          {
            title: "ESLint",
            value: "eslint",
            selected: defaults?.linting.tools?.includes("eslint") ?? true,
          },
          {
            title: "Prettier",
            value: "prettier",
            selected: defaults?.linting.tools?.includes("prettier") ?? true,
          },
        ],
      });
      lintingConfig = {
        ...lintingConfig,
        tools: lintingDetails.tools || [],
      };
    }

    // Configuración de Testing
    const testingResponse = await prompts({
      type: "confirm",
      name: "testingEnabled",
      message: "¿Habilitar testing?",
      initial: defaults?.testing.enabled ?? false,
    });

    let testingConfig: ProjectConfig["sections"]["testing"] = {
      enabled: testingResponse.testingEnabled || false,
    };

    if (testingResponse.testingEnabled) {
      const testingDetails = await prompts({
        type: "select",
        name: "framework",
        message: "Framework de testing:",
        choices: [
          { title: "Jest", value: "jest" },
          { title: "Vitest", value: "vitest" },
          { title: "Cypress", value: "cypress" },
        ],
      });
      testingConfig = {
        ...testingConfig,
        framework:
          testingDetails.framework as ProjectConfig["sections"]["testing"]["framework"],
      };
    }

    // Configuración de Git
    const gitResponse = await prompts([
      {
        type: "confirm",
        name: "gitInit",
        message: "¿Inicializar repositorio Git?",
        initial: defaults?.git.init ?? true,
      },
      {
        type: "text",
        name: "firstCommitMessage",
        message: "Mensaje del primer commit:",
        initial: "Initial commit from DevBooster",
      },
    ]);

    // Configuración de Deploy
    const deployResponse = await prompts({
      type: "confirm",
      name: "deployEnabled",
      message: "¿Habilitar configuración de despliegue?",
      initial: defaults?.deploy.enabled ?? false,
    });

    let deployConfig: ProjectConfig["sections"]["deploy"] = {
      enabled: deployResponse.deployEnabled || false,
    };

    if (deployResponse.deployEnabled) {
      const deployDetails = await prompts({
        type: "select",
        name: "platform",
        message: "Plataforma de despliegue:",
        choices: [
          { title: "Vercel", value: "vercel" },
          { title: "Netlify", value: "netlify" },
          { title: "Heroku", value: "heroku" },
        ],
      });
      deployConfig = {
        ...deployConfig,
        platform:
          deployDetails.platform as ProjectConfig["sections"]["deploy"]["platform"],
      };
    }

    return {
      projectName: nameResponse.projectName,
      template: templateResponse.template,
      sections: {
        cicd: cicdConfig,
        linting: lintingConfig,
        testing: testingConfig,
        git: {
          init: gitResponse.gitInit || false,
          firstCommitMessage:
            gitResponse.firstCommitMessage || "Initial commit from DevBooster",
        },
        deploy: deployConfig,
      },
    };
  }

  async confirmConfig(config: ProjectConfig): Promise<boolean> {
    console.log("\n📋 Resumen de configuración:");
    console.log(`Proyecto: ${config.projectName}`);
    console.log(`Plantilla: ${config.template}`);
    console.log("\nSecciones:");
    console.log(`  CI/CD: ${config.sections.cicd.enabled ? "✅" : "❌"}`);
    console.log(`  Linting: ${config.sections.linting.enabled ? "✅" : "❌"}`);
    console.log(`  Testing: ${config.sections.testing.enabled ? "✅" : "❌"}`);
    console.log(`  Git: ${config.sections.git.init ? "✅" : "❌"}`);
    console.log(`  Deploy: ${config.sections.deploy.enabled ? "✅" : "❌"}`);

    const response = await prompts({
      type: "confirm",
      name: "confirm",
      message: "¿Deseas aplicar estas opciones?",
      initial: true,
    });

    return response.confirm || false;
  }
}
