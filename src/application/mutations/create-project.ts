// 013: RF-1, RF-10, RF-12..RF-18, RF-20..RF-23, RF-27.
import path from "node:path";

import { Project, type ProjectConfig } from "../../domain/entities/Project.js";
import type {
  AddonName,
  AddonRepository,
} from "../../domain/ports/AddonRepository.js";
import type { GitInitializer } from "../../domain/ports/GitInitializer.js";
import type { ProjectGenerator } from "../../domain/ports/ProjectGenerator.js";
import type { TemplateRepository } from "../../domain/ports/TemplateRepository.js";
import { isValidProjectName } from "../../domain/project/name.js";
import { gitSteps } from "../../domain/project/next-steps.js";
import {
  DEFAULT_COMMIT,
  normalizeConfig,
} from "../../domain/project/options.js";

export interface ProjectCreationPorts {
  templates: TemplateRepository;
  generator: ProjectGenerator;
  addons: AddonRepository;
  git: GitInitializer;
  /** Errors of the file against the schema; empty when it is valid. */
  schemaErrors: (config: unknown) => Promise<string[]>;
}

export interface CreatedProject {
  project: Project;
  notices: string[];
}

export async function readProjectConfig(
  ports: Pick<ProjectCreationPorts, "schemaErrors">,
  raw: unknown
): Promise<ProjectConfig> {
  const shape = await ports.schemaErrors(raw);
  const result = normalizeConfig(raw);
  // RF-11.F1: schema errors and option errors are reported together.
  const errors = [...shape, ...(result.errors ?? [])];
  if (!result.config || errors.length > 0)
    throw new Error(`Configuración inválida: ${errors.join("; ")}`);
  return result.config;
}

export async function createProject(
  ports: ProjectCreationPorts,
  config: ProjectConfig,
  targetPath: string,
  signal?: AbortSignal
): Promise<CreatedProject> {
  const target = path.resolve(targetPath);
  const name = path.basename(target);
  // RF-14.F1: an invalid name writes nothing.
  if (!isValidProjectName(name)) {
    throw new Error(
      `Nombre de proyecto no válido: ${JSON.stringify(name)}. Usa minúsculas, números, - y _, empezando por letra o número`
    );
  }
  const template = await ports.templates.findByName(config.template);
  if (!template) {
    throw new Error(`Template '${config.template}' not found`);
  }

  const notices: string[] = [];
  // RF-13.H1: warn only when the file says another name (RF-13.E1).
  if (config.projectName && config.projectName !== name) {
    notices.push(
      `El archivo dice ${JSON.stringify(config.projectName)}; se usa el nombre de la carpeta: '${name}'.`
    );
  }

  const { linting, testing, typecheck, checks, git } = config.sections;
  const selected: AddonName[] = [];
  // RF-9.H1: only the enabled tools add their files, dependencies and tasks.
  if (linting.enabled && linting.tools?.includes("eslint"))
    selected.push("eslint");
  if (linting.enabled && linting.tools?.includes("prettier"))
    selected.push("prettier");
  if (testing.enabled) selected.push("jest");
  if (typecheck?.enabled) selected.push("typecheck");
  if (checks?.enabled) selected.push("checks");

  const addons = await Promise.all(
    selected.map(addon => ports.addons.load(addon, template.name))
  );
  const project = new Project({ ...config, projectName: name }, target);
  // 014: RF-16.H1: `version` is only valid in the root configuration, so a project inside a repository does not pin it.
  const nested = await ports.git.isInsideRepository(path.dirname(target));
  const undo = await ports.generator.generate(
    project,
    template,
    addons,
    signal,
    !nested
  );

  // RF-10.H1: default commit message. RF-21.H1, RF-27.E1: never nest a repository.
  const message = git.firstCommitMessage || DEFAULT_COMMIT;
  const inside =
    (git.init || checks?.enabled) &&
    (await ports.git.isInsideRepository(target));
  let committed = false;
  let started = false;
  // RF-21.H1: inside a repository, no init and no commit. RF-10.E1: Git off.
  if (git.init && inside) {
    notices.push(
      "El destino ya está en un repositorio Git: no se inicia otro ni se hace commit."
    );
  } else if (git.init && !signal?.aborted) {
    started = true;
    try {
      await ports.git.init(target, message, signal);
      committed = true;
    } catch (error) {
      // RF-17.H1: a Git failure keeps the project; RF-17.S1: only the cause is shown.
      if (!signal?.aborted) {
        const cause = error instanceof Error ? error.message : String(error);
        notices.push(
          [
            `El proyecto está creado, pero Git falló: ${cause}`,
            "Para completarlo:",
            ...gitSteps(target, message, true),
          ].join("\n")
        );
      }
    }
  }

  // RF-20: an interruption at any point leaves nothing behind.
  // RF-20.H1: remove the repository and files; RF-20.F1: name what stays.
  if (signal?.aborted) {
    if (started) await ports.git.discard(target);
    const left = await undo();
    throw new Error(
      left.length === 0
        ? "Creación interrumpida"
        : `Creación interrumpida. No se pudo borrar: ${left.join(", ")}`
    );
  }

  // 014: RF-16.H1, RF-16.E1: without checks there is nothing to review, so there is no notice.
  if (nested && checks?.enabled && ports.generator.toolVersion) {
    notices.push(
      `La versión no se fija porque el proyecto está dentro de otro repositorio. Para fijarla, añade \`version: ${ports.generator.toolVersion}\` al .devbooster/config.yaml de su raíz.`
    );
  }

  // RF-27.H1: without a commit, say how to put the files in Git.
  if (checks?.enabled && !committed) {
    notices.push(
      [
        "`devbooster check` solo revisa archivos que están en Git:",
        ...gitSteps(target, message, !inside),
      ].join("\n")
    );
  }
  return { project, notices };
}
