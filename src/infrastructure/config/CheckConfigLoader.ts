// 001: RF-2.H1, RF-2.F1, RF-3.F1 (config location), RF-4.E1, RF-4.F1, RF-4.S1, RF-7.F1, RF-8.F1, RF-9.E1, RF-9.F1, INV-1.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv, { type ErrorObject, type ValidateFunction } from "ajv";
import picomatch from "picomatch";
import yaml from "yaml";

import type { CheckConfig, Rule } from "../../domain/entities/CheckConfig.js";
import type { Severity } from "../../domain/entities/Finding.js";

export type LoadResult =
  | { config: CheckConfig; errors?: undefined }
  | { config?: undefined; errors: string[] };

let validator: ValidateFunction | undefined;

function schemaValidator(): ValidateFunction {
  // No fallback schema: if the schema cannot be loaded the check must fail, never pass.
  if (!validator) {
    const schemaPath = fileURLToPath(
      new URL("../../../check.schema.json", import.meta.url)
    );
    validator = new Ajv({ allErrors: true }).compile(
      JSON.parse(fs.readFileSync(schemaPath, "utf8"))
    );
  }
  return validator;
}

const toPath = (instancePath: string): string =>
  instancePath
    .replace(/\/(\d+)/g, "[$1]")
    .replace(/\/([^/[]+)/g, ".$1")
    .replace(/^\./, "");

function formatSchemaError(error: ErrorObject): string {
  const base = toPath(error.instancePath);
  const at = (name: string) => (base ? `${base}.${name}` : name);
  switch (error.keyword) {
    case "required":
      return `${at(String(error.params.missingProperty))}: es obligatorio`;
    case "additionalProperties":
      return `${at(String(error.params.additionalProperty))}: clave desconocida`;
    case "const":
      return `${base || "root"}: debe ser ${JSON.stringify(error.params.allowedValue)}`;
    case "enum":
      return `${base || "root"}: debe ser uno de: ${(error.params.allowedValues as unknown[]).join(", ")}`;
    default:
      return `${base || "root"}: ${error.message ?? "inválido"}`;
  }
}

// eslint-disable-next-line no-control-regex -- control characters are the target of this pattern
const CONTROL = /[\u0000-\u001f\u007f]/;

function invalidPattern(pattern: string): boolean {
  return (
    pattern === "" ||
    pattern.startsWith("/") ||
    /^[A-Za-z]:[\\/]/.test(pattern) ||
    pattern.split("/").includes("..") ||
    CONTROL.test(pattern)
  );
}

function semanticErrors(raw: unknown): string[] {
  const rules = (raw as { rules?: unknown } | null)?.rules;
  if (!Array.isArray(rules)) return [];
  const errors: string[] = [];
  const seen = new Map<string, number[]>();
  rules.forEach((rule: unknown, index) => {
    if (typeof rule !== "object" || rule === null) return;
    const { id, include, exclude, patterns } = rule as Record<string, unknown>;
    if (typeof id === "string") seen.set(id, [...(seen.get(id) ?? []), index]);
    for (const [name, list] of [
      ["include", include],
      ["exclude", exclude],
      ["patterns", patterns],
    ] as const) {
      if (!Array.isArray(list)) continue;
      list.forEach((pattern: unknown, at) => {
        if (typeof pattern === "string" && invalidPattern(pattern)) {
          errors.push(
            `rules[${index}].${name}[${at}]: patrón inválido (vacío, absoluto, con ".." o con caracteres de control)`
          );
        } else if (typeof pattern === "string") {
          // RF-7.F1: a pattern picomatch cannot compile is a config error with its path, not a late crash.
          try {
            picomatch(pattern);
          } catch (error) {
            errors.push(
              `rules[${index}].${name}[${at}]: patrón no compilable (${error instanceof Error ? error.message : String(error)})`
            );
          }
        }
      });
    }
  });
  for (const [id, positions] of seen) {
    if (positions.length > 1) {
      errors.push(
        `${positions.map(p => `rules[${p}]`).join(" y ")}: el id ${JSON.stringify(id)} está duplicado`
      );
    }
  }
  return errors;
}

export async function loadCheckConfig(
  root: string,
  cwd: string,
  configPath?: string
): Promise<LoadResult> {
  const target = configPath
    ? path.resolve(cwd, configPath)
    : path.join(root, ".devbooster", "config.yaml");
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(target);
  } catch {
    return {
      errors: [
        `No se encontró el config: ${target}. Créalo con \`schema: 1\` y una lista \`rules\`.`,
      ],
    };
  }
  if (!stat.isFile())
    return { errors: [`${target}: no es un archivo legible`] };

  let text: string;
  try {
    text = await fs.promises.readFile(target, "utf8");
  } catch (error) {
    return {
      errors: [
        `${target}: no se pudo leer (${error instanceof Error ? error.message : String(error)})`,
      ],
    };
  }

  // The ambient declaration of "yaml" only exposes parse/stringify, so parse() errors carry the position.
  let raw: unknown;
  try {
    raw = yaml.parse(text);
  } catch (error) {
    const { linePos, message } = error as {
      linePos?: Array<{ line: number; col: number }>;
      message?: string;
    };
    const pos = linePos?.[0];
    return {
      errors: [
        `YAML inválido en línea ${pos?.line ?? "?"}, columna ${pos?.col ?? "?"}: ${String(message ?? error).split("\n")[0]}`,
      ],
    };
  }

  const validate = schemaValidator();
  const errors = [
    ...(validate(raw) ? [] : (validate.errors ?? []).map(formatSchemaError)),
    ...semanticErrors(raw),
  ];
  if (errors.length > 0) return { errors };

  const rules: Rule[] = (
    raw as { rules: Array<Record<string, unknown>> }
  ).rules.map(rule => ({
    id: rule.id as string,
    type: "file-naming",
    severity: (rule.severity as Severity | undefined) ?? "blocker",
    include: rule.include as string[],
    exclude: (rule.exclude as string[] | undefined) ?? [],
    patterns: rule.patterns as string[],
  }));
  return { config: { schema: 1, rules } };
}
