// 006: RF-14.H1, RF-14.E1 (effective rules with their layer), RF-14.F1, RF-14.S1 (a directory inside the repository), INV-1.
import path from "node:path";

import { effectiveRulesFor } from "../../../../application/queries/effective-rules.js";
import type { ResolvedScopes } from "../../../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../../../domain/ports/RepositoryFiles.js";
import { escapeControl, type CheckIO } from "../check/check.js";

export interface ConfigCommandPorts {
  files: RepositoryFiles;
  resolveConfig: (
    root: string,
    cwd: string,
    configPath?: string
  ) => Promise<ResolvedScopes>;
}

export interface ConfigOptions {
  path?: string;
  format?: string;
  config?: string;
}

export async function executeConfig(
  options: ConfigOptions,
  cwd: string,
  ports: ConfigCommandPorts,
  io: CheckIO
): Promise<number> {
  const fail = (lines: string[]): number => {
    for (const text of lines) io.stderr(escapeControl(text) + "\n");
    return 2;
  };
  const format = options.format ?? "text";
  if (!["text", "json"].includes(format))
    return fail([
      `Formato no válido: ${JSON.stringify(format)}. Valores válidos: text, json`,
    ]);
  try {
    const root = await ports.files.root(cwd);
    let dir = "";
    if (options.path !== undefined) {
      const relative = path
        .relative(root, path.resolve(cwd, options.path))
        .split(path.sep)
        .join("/");
      if (
        relative === ".." ||
        relative.startsWith("../") ||
        path.isAbsolute(relative)
      )
        return fail([
          `${options.path}: debe ser un directorio dentro del repositorio`,
        ]);
      dir = relative === "." ? "" : relative;
    }
    if (
      dir !== "" &&
      !(await ports.files.list(root)).some(file => file.startsWith(`${dir}/`))
    ) {
      return fail([`El directorio ${dir} no existe en el repositorio`]);
    }
    const resolved = await ports.resolveConfig(root, cwd, options.config);
    if (!resolved.scopes) return fail(resolved.errors);
    const rules = effectiveRulesFor(resolved.scopes, dir);
    if (format === "json") {
      io.stdout(JSON.stringify({ directory: dir, rules }, null, 2) + "\n");
      return 0;
    }
    const lines = [`Reglas efectivas en ${dir === "" ? "la raíz" : dir}`];
    for (const rule of rules) {
      const note =
        rule.severity === "off"
          ? ` (apagada: ${rule.reason ?? ""})`
          : rule.reason !== undefined
            ? ` (rebajada: ${rule.reason}${rule.until ? `, hasta ${rule.until}` : ""})`
            : "";
      // RF-9.H1, RF-9.E1: a downgraded rule is labelled with the layer that declared the downgrade.
      lines.push(
        `  ${rule.id}  ${rule.type}  ${rule.severity}  ${rule.reason !== undefined ? (rule.severityLayer ?? rule.layer) : rule.layer}${note}`
      );
    }
    io.stdout(lines.map(escapeControl).join("\n") + "\n");
    return 0;
  } catch (error) {
    return fail([error instanceof Error ? error.message : String(error)]);
  }
}
