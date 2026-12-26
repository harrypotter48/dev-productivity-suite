// 013: RF-8, RF-10, RF-12, RF-24 — the questions of a new project. Cancelling any of them stops everything.
import prompts from "prompts";

import type { Template } from "../../domain/entities/Template.js";
import { isValidProjectName } from "../../domain/project/name.js";
import { DEFAULT_COMMIT } from "../../domain/project/options.js";

export const CANCELLED = "Creación cancelada";

type Question = Parameters<typeof prompts>[0];

export class InteractiveConfigService {
  /** Returns the answers in the shape of a configuration file. */
  async collectProjectConfig(
    templates: Template[],
    selected: Template | undefined,
    askName: boolean
  ): Promise<Record<string, unknown>> {
    console.log("🚀 DevBooster - Configuración Interactiva\n");

    // RF-1.H1: ask only among the offered templates, unless one was given.
    const template =
      selected?.name ??
      (await this.ask<string>({
        type: "select",
        name: "value",
        message: "Selecciona una plantilla:",
        choices: templates.map(entry => ({
          title: `${entry.name} - ${entry.description}`,
          value: entry.name,
        })),
      }));

    // RF-12.H1: with a destination the name is not asked. RF-14.F1: validated.
    const projectName = askName
      ? await this.ask<string>({
          type: "text",
          name: "value",
          message: "Nombre del proyecto:",
          validate: (value: string) =>
            isValidProjectName(value) ||
            "Usa minúsculas, números, - y _, empezando por letra o número",
        })
      : "";

    const yes = (message: string) =>
      this.ask<boolean>({
        type: "confirm",
        name: "value",
        message,
        initial: true,
      });
    // RF-8.H1: every tool is proposed as yes. RF-9.H1: a no leaves it out.
    const tools = [
      ...((await yes("¿Agregar ESLint?")) ? ["eslint"] : []),
      ...((await yes("¿Agregar Prettier?")) ? ["prettier"] : []),
    ];
    const testing = await yes("¿Agregar tests con Jest?");
    const typecheck = await yes("¿Agregar la tarea de typecheck?");
    const checks = await yes("¿Agregar los checks de DevBooster?");
    const init = await yes("¿Iniciar un repositorio Git?");
    // RF-10.E1: without Git there is no message to ask.
    const message = init
      ? await this.ask<string>({
          type: "text",
          name: "value",
          message: "Mensaje del primer commit:",
          initial: DEFAULT_COMMIT,
        })
      : DEFAULT_COMMIT;

    return {
      // RF-12.H1: no name in the answers when the destination already gives it.
      ...(projectName ? { projectName } : {}),
      template,
      sections: {
        linting: { enabled: tools.length > 0, tools },
        testing: { enabled: testing },
        typecheck: { enabled: typecheck },
        checks: { enabled: checks },
        git: { init, firstCommitMessage: message },
      },
    };
  }

  async confirm(summary: string[]): Promise<boolean> {
    console.log(`\n📋 Resumen de configuración:\n${summary.join("\n")}`);
    return this.ask<boolean>({
      type: "confirm",
      name: "value",
      message: "¿Deseas aplicar estas opciones?",
      initial: true,
    });
  }

  private async ask<T>(question: Question): Promise<T> {
    const answer = await prompts(question, {
      onCancel: () => {
        throw new Error(CANCELLED);
      },
    });
    const value = (answer as { value?: unknown }).value;
    // RF-8.F1: a cancelled question is never read as "no".
    if (value === undefined) throw new Error(CANCELLED);
    return value as T;
  }
}
