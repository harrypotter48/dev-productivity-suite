// 013: RF-1, RF-2, RF-8..RF-11, RF-24 — one reading of the configuration of a new project.
import type { ProjectConfig } from "../entities/Project.js";

export const TEMPLATE_NAMES = ["next", "react", "nest"];
const RENAMED: Record<string, string> = {
  "react-next": "next",
  "react-vite": "react",
  "basic-web": "next",
};
export const DEFAULT_COMMIT = "Initial commit from DevBooster";

const SECTION_KEYS: Record<string, string[]> = {
  linting: ["enabled", "tools"],
  testing: ["enabled", "framework"],
  typecheck: ["enabled"],
  checks: ["enabled"],
  git: ["init", "firstCommitMessage"],
  cicd: ["enabled", "provider", "deployOnPush"],
  deploy: ["enabled", "platform"],
};

export type NormalizedConfig =
  | { config: ProjectConfig; errors?: undefined }
  | { config?: undefined; errors: string[] };

type Raw = Record<string, unknown>;
// RF-11.S1: only known shapes are read; anything else is rejected.
const isObject = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function templateError(name: string): string | undefined {
  // RF-2.H1: a retired name says its replacement. RF-1.F1: unknown names fail.
  if (RENAMED[name])
    return `La plantilla '${name}' se llama ahora '${RENAMED[name]}'`;
  if (!TEMPLATE_NAMES.includes(name))
    return `Template '${name}' not found. Plantillas: ${TEMPLATE_NAMES.join(", ")}`;
  return undefined;
}

export function normalizeConfig(raw: unknown): NormalizedConfig {
  // RF-11.S1: nothing is written for a configuration that cannot be read.
  if (!isObject(raw))
    return { errors: ["La configuración debe ser un objeto"] };
  const errors: string[] = [];
  for (const key of Object.keys(raw))
    // RF-11.S1: an unknown top-level key is an error.
    if (!["projectName", "template", "sections"].includes(key))
      errors.push(`${key}: clave desconocida`);

  // RF-1.F1: a missing or unknown template is an error.
  const template = typeof raw.template === "string" ? raw.template : "";
  const wrongTemplate = templateError(template);
  if (wrongTemplate) errors.push(wrongTemplate);

  // RF-9.F1: a section of the wrong type is an error.
  const sections = raw.sections ?? {};
  if (!isObject(sections))
    return { errors: [...errors, "sections: debe ser un objeto"] };

  const read: Record<string, Raw> = {};
  for (const [name, value] of Object.entries(sections)) {
    // RF-11.S1: unknown sections and keys are errors, never ignored.
    if (!SECTION_KEYS[name]) errors.push(`sections.${name}: clave desconocida`);
    else if (!isObject(value))
      errors.push(`sections.${name}: debe ser un objeto`);
    else {
      read[name] = value;
      for (const key of Object.keys(value))
        if (!SECTION_KEYS[name].includes(key))
          errors.push(`sections.${name}.${key}: clave desconocida`);
    }
  }

  const flag = (section: string, key: string, fallback: boolean): boolean => {
    const value = read[section]?.[key];
    // RF-8.E1: an option that is not mentioned keeps its default. RF-9.F1: only booleans.
    if (value === undefined) return fallback;
    if (typeof value === "boolean") return value;
    errors.push(`sections.${section}.${key}: debe ser true o false`);
    return fallback;
  };

  const linting = flag("linting", "enabled", true);
  let tools = ["eslint", "prettier"];
  const listed = read.linting?.tools;
  // RF-11.F1: every retired lint tool is named in the error.
  if (linting && listed !== undefined) {
    if (!Array.isArray(listed))
      errors.push("sections.linting.tools: debe ser una lista");
    else {
      for (const tool of listed)
        if (!tools.includes(tool as string))
          errors.push(
            `sections.linting.tools: ${String(tool)} ya no se ofrece`
          );
      tools = tools.filter(tool => listed.includes(tool));
    }
  }

  const testing = flag("testing", "enabled", true);
  const framework = read.testing?.framework;
  // RF-11.F1: Jest is the only test framework offered.
  if (testing && framework !== undefined && framework !== "jest")
    errors.push(
      `sections.testing.framework: ${String(framework)} ya no se ofrece`
    );

  // RF-11.H1: CI or deploy turned on fails. RF-11.E1: turned off is accepted.
  for (const retired of ["cicd", "deploy"])
    if (flag(retired, "enabled", false))
      errors.push(`sections.${retired}: esa opción ya no se ofrece`);

  const typecheck = flag("typecheck", "enabled", true);
  const checks = flag("checks", "enabled", true);
  const init = flag("git", "init", true);
  const message = read.git?.firstCommitMessage;
  // INV-2: a message that is not text would have no effect, so it fails.
  if (message !== undefined && typeof message !== "string")
    errors.push("sections.git.firstCommitMessage: debe ser un texto");

  // RF-11.F1: all the errors are reported together.
  if (errors.length > 0) return { errors };
  return {
    config: {
      // RF-12.F1: without a text name only the argument can name the project.
      projectName: typeof raw.projectName === "string" ? raw.projectName : "",
      template,
      sections: {
        cicd: { enabled: false },
        // RF-9.H1: a disabled tool is not listed.
        linting: { enabled: linting, tools: linting ? tools : [] },
        testing: { enabled: testing, framework: "jest" },
        typecheck: { enabled: typecheck },
        checks: { enabled: checks },
        git: {
          init,
          // RF-10.H1: an empty message falls back to the default one.
          firstCommitMessage: (message as string | undefined) || DEFAULT_COMMIT,
        },
        deploy: { enabled: false },
      },
    },
  };
}
