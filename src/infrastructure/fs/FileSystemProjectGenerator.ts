import path from "path";

import fs from "fs-extra";

import { Project } from "../../domain/entities/Project.js";
import { Template } from "../../domain/entities/Template.js";
import { ProjectGenerator } from "../../domain/repositories/ProjectGenerator.js";
import { TemplateRepository } from "../../domain/repositories/TemplateRepository.js";

export class FileSystemProjectGenerator implements ProjectGenerator {
  constructor(private templateRepository: TemplateRepository) {}

  async generate(project: Project): Promise<void> {
    console.log(`\n🚀 Generando proyecto: ${project.name}`);

    // Obtener la plantilla
    const template = await this.templateRepository.findByName(project.template);
    if (!template) {
      throw new Error(`Template '${project.template}' not found`);
    }

    // Crear directorio del proyecto
    const projectPath = path.resolve(project.targetPath);
    await fs.ensureDir(projectPath);

    // Copiar archivos de la plantilla
    console.log("📁 Copiando archivos de la plantilla...");
    await this.copyTemplateFiles(template, projectPath);

    // Aplicar configuraciones según las secciones habilitadas
    console.log("⚙️ Aplicando configuraciones...");
    await this.applyConfigurations(project, projectPath);

    // Ejecutar scripts de setup
    console.log("🔧 Ejecutando scripts de setup...");
    await this.runSetupScripts(project, projectPath);

    console.log(`\n✅ Proyecto generado exitosamente en: ${projectPath}`);
  }

  async validateProject(project: Project): Promise<boolean> {
    // Verificar que la plantilla existe
    const templateExists = await this.templateRepository.exists(
      project.template
    );
    if (!templateExists) {
      console.error(`Template '${project.template}' not found`);
      return false;
    }

    // Verificar que el directorio de destino no existe o está vacío
    const targetPath = path.resolve(project.targetPath);
    const exists = await fs.pathExists(targetPath);
    if (exists) {
      const files = await fs.readdir(targetPath);
      if (files.length > 0) {
        console.error(`Directory '${targetPath}' is not empty`);
        return false;
      }
    }

    return true;
  }

  private async copyTemplateFiles(
    template: Template,
    projectPath: string
  ): Promise<void> {
    try {
      await fs.copy(template.filesPath, projectPath);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`Error copying template files: ${errorMessage}`);
    }
  }

  private async applyConfigurations(
    project: Project,
    projectPath: string
  ): Promise<void> {
    // Aplicar configuración de CI/CD
    if (project.hasSection("cicd")) {
      await this.applyCICDConfig(project, projectPath);
    }

    // Aplicar configuración de linting
    if (project.hasSection("linting")) {
      await this.applyLintingConfig(project, projectPath);
    }

    // Aplicar configuración de testing
    if (project.hasSection("testing")) {
      await this.applyTestingConfig(project, projectPath);
    }

    // Aplicar configuración de deploy
    if (project.hasSection("deploy")) {
      await this.applyDeployConfig(project, projectPath);
    }
  }

  private async applyCICDConfig(
    project: Project,
    projectPath: string
  ): Promise<void> {
    const cicdConfig = project.getSectionConfig("cicd");
    const provider = cicdConfig.provider;

    if (provider === "github-actions") {
      const workflowsDir = path.join(projectPath, ".github", "workflows");
      await fs.ensureDir(workflowsDir);

      const workflowContent = this.generateGitHubActionsWorkflow(project);
      await fs.writeFile(path.join(workflowsDir, "ci.yml"), workflowContent);
    }
  }

  private async applyLintingConfig(
    project: Project,
    projectPath: string
  ): Promise<void> {
    const lintingConfig = project.getSectionConfig("linting");
    const tools = lintingConfig.tools || [];

    if (tools.includes("eslint")) {
      await this.setupESLint(projectPath);
    }

    if (tools.includes("prettier")) {
      await this.setupPrettier(projectPath);
    }
  }

  private async applyTestingConfig(
    project: Project,
    projectPath: string
  ): Promise<void> {
    const testingConfig = project.getSectionConfig("testing");
    const framework = testingConfig.framework;

    if (framework === "jest") {
      await this.setupJest(projectPath);
    } else if (framework === "vitest") {
      await this.setupVitest(projectPath);
    }
  }

  private async applyDeployConfig(
    project: Project,
    projectPath: string
  ): Promise<void> {
    const deployConfig = project.getSectionConfig("deploy");
    const platform = deployConfig.platform;

    if (platform === "vercel") {
      await this.setupVercel(projectPath);
    } else if (platform === "netlify") {
      await this.setupNetlify(projectPath);
    }
  }

  private async runSetupScripts(
    project: Project,
    projectPath: string
  ): Promise<void> {
    // Inicializar Git si está habilitado
    if (project.hasSection("git") && project.getSectionConfig("git").init) {
      await this.initGit(project, projectPath);
    }
  }

  private generateGitHubActionsWorkflow(project: Project): string {
    return `name: CI

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
    - uses: actions/checkout@v3

    - name: Use Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'npm'

    - name: Install dependencies
      run: npm ci

    - name: Run linting
      run: npm run lint

    - name: Run tests
      run: npm test

    - name: Build
      run: npm run build
`;
  }

  private async setupESLint(projectPath: string): Promise<void> {
    const eslintConfig = {
      extends: ["eslint:recommended"],
      env: {
        node: true,
        es2022: true,
      },
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: "module",
      },
    };

    await fs.writeFile(
      path.join(projectPath, ".eslintrc.json"),
      JSON.stringify(eslintConfig, null, 2)
    );
  }

  private async setupPrettier(projectPath: string): Promise<void> {
    const prettierConfig = {
      semi: true,
      trailingComma: "es5",
      singleQuote: false,
      printWidth: 80,
      tabWidth: 2,
    };

    await fs.writeFile(
      path.join(projectPath, ".prettierrc"),
      JSON.stringify(prettierConfig, null, 2)
    );
  }

  private async setupJest(projectPath: string): Promise<void> {
    const jestConfig = {
      testEnvironment: "node",
      testMatch: ["**/__tests__/**/*.js", "**/?(*.)+(spec|test).js"],
      collectCoverageFrom: ["src/**/*.js", "!src/**/*.test.js"],
    };

    await fs.writeFile(
      path.join(projectPath, "jest.config.js"),
      `module.exports = ${JSON.stringify(jestConfig, null, 2)};`
    );
  }

  private async setupVitest(projectPath: string): Promise<void> {
    const vitestConfig = {
      test: {
        globals: true,
        environment: "node",
      },
    };

    await fs.writeFile(
      path.join(projectPath, "vitest.config.js"),
      `export default ${JSON.stringify(vitestConfig, null, 2)};`
    );
  }

  private async setupVercel(projectPath: string): Promise<void> {
    const vercelConfig = {
      version: 2,
      builds: [
        {
          src: "package.json",
          use: "@vercel/node",
        },
      ],
    };

    await fs.writeFile(
      path.join(projectPath, "vercel.json"),
      JSON.stringify(vercelConfig, null, 2)
    );
  }

  private async setupNetlify(projectPath: string): Promise<void> {
    const netlifyConfig = {
      build: {
        command: "npm run build",
        publish: "dist",
      },
    };

    await fs.writeFile(
      path.join(projectPath, "netlify.toml"),
      `[build]
  command = "${netlifyConfig.build.command}"
  publish = "${netlifyConfig.build.publish}"
`
    );
  }

  private async initGit(project: Project, projectPath: string): Promise<void> {
    const { execSync } = await import("child_process");
    const gitConfig = project.getSectionConfig("git");

    try {
      // Inicializar repositorio Git
      execSync("git init", { cwd: projectPath, stdio: "pipe" });

      // Agregar todos los archivos
      execSync("git add .", { cwd: projectPath, stdio: "pipe" });

      // Hacer el primer commit
      const commitMessage =
        gitConfig.firstCommitMessage || "Initial commit from DevBooster";
      execSync(`git commit -m "${commitMessage}"`, {
        cwd: projectPath,
        stdio: "pipe",
      });

      console.log("✅ Repositorio Git inicializado");
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.warn("⚠️ Error initializing Git repository:", errorMessage);
    }
  }
}
