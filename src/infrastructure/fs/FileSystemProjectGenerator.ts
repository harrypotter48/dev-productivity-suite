import { execFileSync } from "node:child_process";
import path from "node:path";

import fs from "fs-extra";

import type { Project } from "../../domain/entities/Project.js";
import type { ProjectAddon } from "../../domain/entities/ProjectAddon.js";
import type { Template } from "../../domain/entities/Template.js";
import type { ProjectGenerator } from "../../domain/ports/ProjectGenerator.js";

import { planProjectFiles } from "./plan-project-files.js";

export class FileSystemProjectGenerator implements ProjectGenerator {
  async generate(
    project: Project,
    template: Template,
    addons: readonly ProjectAddon[]
  ): Promise<void> {
    const target = path.resolve(project.targetPath);
    await this.validateDestination(target);
    const files = await planProjectFiles(template, project.name, addons);
    await this.validateDestination(target);

    await fs.ensureDir(target);
    await fs.copy(template.filesPath, target, {
      overwrite: false,
      errorOnExist: true,
      filter: source =>
        source !== path.join(template.filesPath, "package.json"),
    });
    for (const [relative, content] of files) {
      const output = path.join(target, relative);
      await fs.outputFile(output, content, { flag: "wx" });
    }

    for (const relative of ["README.md", "index.html", "app/layout.tsx"]) {
      const file = path.join(target, relative);
      if (await fs.pathExists(file)) {
        const content = await fs.readFile(file, "utf8");
        if (content.includes("{{projectName}}")) {
          await fs.writeFile(
            file,
            content.split("{{projectName}}").join(project.name)
          );
        }
      }
    }

    if (project.hasSection("testing"))
      await this.applyTestingConfig(project, target);
    if (project.hasSection("deploy"))
      await this.applyDeployConfig(project, target);
    if (project.hasSection("git")) await this.initGit(project, target);
  }

  private async validateDestination(target: string): Promise<void> {
    const entry = await fs
      .lstat(target)
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return undefined;
        throw error;
      });
    if (
      entry &&
      (!entry.isDirectory() || (await fs.readdir(target)).length > 0)
    ) {
      throw new Error(
        `Invalid project destination: ${target} debe ser un directorio vacío o inexistente`
      );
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

  private async setupJest(projectPath: string): Promise<void> {
    const jestConfig = {
      testEnvironment: "node",
      testMatch: ["**/__tests__/**/*.js", "**/?(*.)+(spec|test).js"],
      collectCoverageFrom: ["src/**/*.js", "!src/**/*.test.js"],
    };

    await fs.writeFile(
      path.join(projectPath, "jest.config.cjs"),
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
    const gitConfig = project.getSectionConfig("git");

    try {
      // Inicializar repositorio Git
      execFileSync("git", ["init"], { cwd: projectPath, stdio: "pipe" });

      // Agregar todos los archivos
      execFileSync("git", ["add", "."], { cwd: projectPath, stdio: "pipe" });

      // Hacer el primer commit
      const commitMessage =
        gitConfig.firstCommitMessage || "Initial commit from DevBooster";
      execFileSync("git", ["commit", "-m", commitMessage], {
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
