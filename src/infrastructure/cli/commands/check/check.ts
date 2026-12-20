// 001: RF-15.F1 (format), RF-16.H1 (stderr + exit 2), RF-12.E1, RF-13.H1 (output), RF-11.F1 (closed stdout), INV-4.
import type { Command } from "commander";

import {
  runChecks,
  type CheckPorts,
  type CheckResult,
} from "../../../../application/queries/run-check.js";
import type {
  ConfigScope,
  ResolvedScopes,
} from "../../../../domain/entities/CheckConfig.js";
import type { CheckSummary } from "../../../../domain/entities/Finding.js";
import type { CodeAnalyzer } from "../../../../domain/ports/CodeAnalyzer.js";
import type { ComposeParser } from "../../../../domain/ports/ComposeParser.js";
import type { FileReader } from "../../../../domain/ports/FileReader.js";
import type { ImportParser } from "../../../../domain/ports/ImportParser.js";
import type { ModuleResolver } from "../../../../domain/ports/ModuleResolver.js";
import type { PathMatcher } from "../../../../domain/ports/PathMatcher.js";
import type { RepositoryChanges } from "../../../../domain/ports/RepositoryChanges.js";
import type { RepositoryFiles } from "../../../../domain/ports/RepositoryFiles.js";
import type { SynthRunner } from "../../../../domain/ports/SynthRunner.js";
import type { LoadResult } from "../../../config/CheckConfigLoader.js";

export interface CheckOptions {
  config?: string;
  format?: string;
  /** 005: report only findings of files changed since HEAD (or since --base). */
  changed?: boolean;
  /** 005: compare with this reference and block only on introduced blockers. */
  base?: string;
  /** 006: evaluate only this directory and the scopes that rule there. */
  package?: string;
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
  /** 009: runs the synthesis of the `cdk-template` rule. */
  synth?: SynthRunner;
  changes?: RepositoryChanges;
  /** 005: today as YYYY-MM-DD; injectable for tests. */
  today?: () => string;
  /** 006: discovers and resolves every config of the repository (layers, presets, version). */
  resolveConfig?: (
    root: string,
    cwd: string,
    configPath?: string
  ) => Promise<ResolvedScopes>;
  /** 006: ports of `test-rules` (an in-memory repository). */
  makeTestPorts?: (files: Record<string, string>) => CheckPorts;
  loadConfig: (
    root: string,
    cwd: string,
    configPath?: string
  ) => Promise<LoadResult>;
}

const FORMATS = ["text", "json"];

export const escapeControl = (text: string): string =>
  text.replace(
    // eslint-disable-next-line no-control-regex -- control characters are the target of this pattern
    /[\u0000-\u001f\u007f]/g,
    c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`
  );

const fmt = (summary: CheckSummary): string =>
  `${summary.blocker} blocker, ${summary.warn} warn, ${summary.info} info`;

function renderText(result: CheckResult): string {
  const lines: string[] = [];
  let current: string | undefined;
  for (const f of result.findings) {
    if (f.file !== current) {
      if (current !== undefined) lines.push("");
      lines.push(escapeControl(f.file));
      current = f.file;
    }
    // 005: RF-12.E1 — with --base a pre-existing finding says so.
    lines.push(
      `  ${f.severity}  ${escapeControl(f.rule)}  línea ${f.line}  ${escapeControl(f.message)}${f.introduced === false ? " (preexistente)" : ""}`
    );
    if (f.hint) lines.push(`    Sugerencia: ${escapeControl(f.hint)}`);
    // RF-3.H1, RF-3.E1: the decision line appears only when the rule declares adr.
    if (f.adr !== undefined)
      lines.push(`    Decisión: ${escapeControl(f.adr)}`);
  }
  if (lines.length > 0) lines.push("");
  // 005: RF-9.H1 — notices go before the summary and only when there are any.
  if (result.notices.length > 0) {
    lines.push("Avisos");
    for (const notice of result.notices) {
      lines.push(
        `  [${notice.kind}] ${escapeControl(notice.rule)}: ${escapeControl(notice.message)}`
      );
    }
    lines.push("");
  }
  const split = result.introducedSummary
    ? ` (introducidos: ${fmt(result.introducedSummary.introduced)}; preexistentes: ${fmt(result.introducedSummary.preexisting)})`
    : "";
  // AMEND-CHECK-NO-RULES (006 RF-7.F1): report an empty check in text output.
  if (!result.hasRules) lines.push("Sin reglas configuradas.");
  lines.push(`Resumen: ${fmt(result.summary)}${split}`);
  return lines.join("\n") + "\n";
}

const renderJson = (result: CheckResult): string =>
  JSON.stringify(
    {
      schema: 1,
      findings: result.findings,
      summary: result.introducedSummary
        ? { ...result.summary, ...result.introducedSummary }
        : result.summary,
      // 005: RF-9.E1, RF-9.F1 — the field exists only when there are notices.
      ...(result.notices.length > 0 ? { notices: result.notices } : {}),
    },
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
    for (const line of lines) io.stderr(escapeControl(line) + "\n");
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
    // 006: RF-1.H1 — with the resolver every config of the repository applies; without it, the single-config loader of earlier changes.
    let scopes: ConfigScope[];
    if (ports.resolveConfig) {
      const resolved = await ports.resolveConfig(root, cwd, options.config);
      if (!resolved.scopes) return fail(resolved.errors);
      scopes = resolved.scopes;
    } else {
      const loaded = await ports.loadConfig(root, cwd, options.config);
      if (!loaded.config) return fail(loaded.errors);
      scopes = [
        {
          dir: "",
          rules: loaded.config.rules.map(rule => ({
            rule,
            layer: "raíz",
            shadowedDirs: [],
          })),
        },
      ];
    }
    // 005: RF-16.H1, RF-16.F1 — the changes are computed before any rule runs; a failure is exit 2 and prints nothing.
    let changes:
      | Awaited<ReturnType<RepositoryChanges["changedSince"]>>
      | undefined;
    if (options.changed || options.base !== undefined) {
      if (!ports.changes)
        throw new Error(
          "--changed y --base necesitan acceso a Git, que no está disponible"
        );
      changes = await ports.changes.changedSince(root, options.base);
    }
    const result = await runChecks(ports, scopes, root, {
      packageDir: options.package,
      today: ports.today?.(),
      changes,
      introduce: options.base !== undefined,
      onlyChanged: options.changed === true,
    });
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
    .option(
      "--changed",
      "Reportar solo los hallazgos de archivos cambiados respecto de HEAD"
    )
    .option(
      "--package <dir>",
      "Evaluar solo ese directorio y las capas que rigen en él"
    )
    .option(
      "--base <ref>",
      "Marcar lo introducido desde <ref>; solo bloquea lo introducido"
    )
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
