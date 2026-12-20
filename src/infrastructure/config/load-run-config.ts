import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import yaml from "yaml";

import { projectSchema } from "./project-schema.js";

export const projectConfigPath = ".devbooster/config.yaml";

const yamlDocument = yaml as unknown as {
  parseDocument(text: string, options: { logLevel: "silent" }): {
    errors: unknown[];
    warnings: unknown[];
    toJS(): unknown;
  };
};

// 010: RF-1.E1, INV-1. El comando proviene del documento local validado.
export function validateRunDocument(raw: unknown): string | undefined {
  const validate = projectSchema("#/definitions/runDocument");
  if (validate(raw)) return undefined;
  const error = validate.errors?.[0];
  if (!error) return "run.test: configuración inválida";
  const field = error.instancePath.split("/").filter(Boolean).join(".");
  const key = String(error.params.missingProperty ?? error.params.additionalProperty ?? "");
  const location = [field, key].filter(Boolean).join(".") || "run.test";
  return `${location}: ${error.message ?? "configuración inválida"}`;
}

export async function loadRunCommand(cwd: string): Promise<[string, ...string[]]> {
  const target = path.resolve(cwd, projectConfigPath);
  try {
    if (!(await stat(target)).isFile()) throw new Error("se requiere un archivo regular");
    const document = yamlDocument.parseDocument(await readFile(target, "utf8"), { logLevel: "silent" });
    if (document.errors.length || document.warnings.length) throw new Error("YAML inválido");
    const raw = document.toJS();
    const problem = validateRunDocument(raw);
    if (problem) throw new Error(problem);
    return (raw as { run: { test: [string, ...string[]] } }).run.test;
  } catch (error) {
    const detail = error instanceof Error ? error.message.split("\n")[0] : String(error);
    throw new Error(`${target}: se requiere declarar run.test (${detail})`);
  }
}
