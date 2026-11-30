// 001: RF-15.F1 (format), RF-16.H1 (stderr + exit 2), RF-12.E1, RF-13.H1 (output), RF-11.F1 (closed stdout), INV-4.
import type { Command } from "commander";

import {
  runCheck,
  type CheckResult,
} from "../../../../application/queries/run-check.js";
import type { PathMatcher } from "../../../../domain/ports/PathMatcher.js";
import type { CodeAnalyzer } from "../../../../domain/ports/CodeAnalyzer.js";
import type { ComposeParser } from "../../../../domain/ports/ComposeParser.js";
import type { FileReader } from "../../../../domain/ports/FileReader.js";
import type { ImportParser } from "../../../../domain/ports/ImportParser.js";
import type { ModuleResolver } from "../../../../domain/ports/ModuleResolver.js";
import type { RepositoryFiles } from "../../../../domain/ports/RepositoryFiles.js";
import type { LoadResult } from "../../../config/CheckConfigLoader.js";

export interface CheckOptions {
  config?: string;
  format?: string;
}

export interface CheckIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

export interface CheckCommandPorts {
  files: RepositoryFiles;
  matcher: PathMatcher;
  reader?: FileReader;
  parser?: ImportParser;
  analyzer?: CodeAnalyzer;
  compose?: ComposeParser;
  resolver?: ModuleResolver;
  loadConfig: (
    root: string,
    cwd: string,
    configPath?: string
  ) => Promise<LoadResult>;
}

const FORMATS = ["text", "json"];

const escapeControl = (text: string): string =>
  text.replace(
    // eslint-disable-next-line no-control-regex -- control characters are the target of this pattern
    /[\u0000-\u001f\u007f]/g,
    c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`
  );

function renderText(result: CheckResult): string {
  const lines: string[] = [];
  let current: string | undefined;
  for (const f of result.findings) {
    if (f.file !== current) {
      if (current !== undefined) lines.push("");
      lines.push(escapeControl(f.file));
      current = f.file;
    }
    lines.push(
      `  ${f.severity}  ${escapeControl(f.rule)}  línea ${f.line}  ${escapeControl(f.message)}`
    );
    if (f.hint) lines.push(`    Sugerencia: ${escapeControl(f.hint)}`);
    // RF-3.H1, RF-3.E1: the decision line appears only when the rule declares adr.
    if (f.adr !== undefined)
      lines.push(`    Decisión: ${escapeControl(f.adr)}`);
  }
  if (lines.length > 0) lines.push("");
  const { blocker, warn, info } = result.summary;
  lines.push(`Resumen: ${blocker} blocker, ${warn} warn, ${info} info`);
  return lines.join("\n") + "\n";
}

const renderJson = (result: CheckResult): string =>
  JSON.stringify(
    { schema: 1, findings: result.findings, summary: result.summary },
    null,
    2
  ) + "\n";

/** Runs `check` and returns its exit code (0 pass, 1 gate fails, 2 usage/config/environment error). */
export async function executeCheck(
  options: CheckOptions,
  cwd: string,
  ports: CheckCommandPorts,
  io: CheckIO
): Promise<number> {
  const fail = (lines: string[]): number => {
    for (const line of lines) io.stderr(line + "\n");
    return 2;
  };
  const format = options.format ?? "text";
  if (!FORMATS.includes(format)) {
    return fail([
      `Formato no válido: ${JSON.stringify(format)}. Valores válidos: ${FORMATS.join(", ")}`,
    ]);
  }
  try {
    const root = await ports.files.root(cwd);
    const loaded = await ports.loadConfig(root, cwd, options.config);
    if (!loaded.config) return fail(loaded.errors);
    const result = await runCheck(ports, loaded.config, root);
    try {
      io.stdout(format === "json" ? renderJson(result) : renderText(result));
    } catch {
      // A closed or failing stdout must not change the exit code of the findings.
    }
    return result.exitCode;
  } catch (error) {
    return fail([error instanceof Error ? error.message : String(error)]);
  }
}

export function registerCheckCommand(
  program: Command,
  ports: CheckCommandPorts
): void {
  program
    .command("check")
    .description("Comprobar las reglas mecánicas del repo")
    .option(
      "--config <path>",
      "Archivo de config (por defecto .devbooster/config.yaml en la raíz del repo)"
    )
    .option("--format <format>", "Formato de salida: text o json", "text")
    .action(async (options: CheckOptions) => {
      // RF-11.F1: a closed pipe (`check | head`) emits an async 'error' on stdout; it must not change the exit code.
      process.stdout.on("error", error => {
        if ((error as NodeJS.ErrnoException).code !== "EPIPE") throw error;
      });
      process.exitCode = await executeCheck(options, process.cwd(), ports, {
        stdout: text => void process.stdout.write(text),
        stderr: text => void process.stderr.write(text),
      });
    });
}
