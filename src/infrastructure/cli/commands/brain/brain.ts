// 012: RF-3.F1, RF-19.F1, RF-21.E1, RF-21.F1, RF-21.S1.
import { Command, CommanderError } from "commander";

import { findNotes } from "../../../../application/queries/brain-find.js";
import { readNotes } from "../../../../application/queries/brain-read.js";
import { searchNotes } from "../../../../application/queries/brain-search.js";
import type { Access, Scope } from "../../../../domain/brain/access.js";
import type { VaultSource } from "../../../../domain/ports/VaultSource.js";
import { FileSystemVault } from "../../../brain/FileSystemVault.js";
import { locateVault, VaultError } from "../../../brain/vault-location.js";
import { parseYaml } from "../../../brain/yaml-document.js";

import {
  findText,
  errorText,
  noticeText,
  readText,
  searchText,
  toJson,
} from "./format.js";

export interface BrainIO {
  stdout(text: string): void;
  stderr(text: string): void;
  env: NodeJS.ProcessEnv;
  homeDir: string;
  /** Replaces the file system vault in tests. */
  vault?: VaultSource;
}

/** A value the command does not admit: exit 2. */
class UsageError extends Error {}

interface AccessOptions {
  vault?: string;
  scope?: string;
  includePersonal?: boolean;
  format: string;
}

interface ReadOptions extends AccessOptions {
  section?: string;
  full?: boolean;
}

interface SearchOptions extends AccessOptions {
  tags?: string;
  type?: string;
  limit: string;
  maxChars: string;
}

function oneOf<T extends string>(
  value: string,
  option: string,
  admitted: readonly T[]
): T {
  const found = admitted.find(a => a === value);
  if (!found) {
    throw new UsageError(`${option} admite: ${admitted.join(", ")}.`);
  }
  return found;
}

function positive(value: string, option: string): number {
  if (!/^[1-9]\d*$/.test(value)) {
    throw new UsageError(`${option} debe ser un entero positivo.`);
  }
  return Number(value);
}

async function open(options: AccessOptions, io: BrainIO) {
  const format = oneOf(options.format, "--format", ["text", "json"]);
  const access: Access = {
    scope:
      options.scope === undefined
        ? undefined
        : oneOf<Scope>(options.scope, "--scope", ["trabajo", "personal"]),
    includePersonal: options.includePersonal === true,
  };
  const locate = () =>
    locateVault({
      flag: options.vault,
      env: io.env.DEVBOOSTER_VAULT,
      homeDir: io.homeDir,
    });
  return {
    format,
    access,
    locate,
    deps: { vault: io.vault ?? new FileSystemVault(), parseYaml },
  };
}

function withAccess(command: Command): Command {
  return command
    .option("--vault <ruta>", "raíz del vault (ruta absoluta)")
    .option("--scope <ambito>", "trabajo o personal")
    .option("--include-personal", "consultar también la carpeta personal/")
    .option("--format <formato>", "text o json", "text");
}

function queryCommand(
  program: Command,
  name: string,
  description: string,
  maxChars: string
): Command {
  return (
    withAccess(
      program.command(name).description(description).argument("<texto>")
    )
      // The query is one argument: unquoted extra words must not be dropped.
      .allowExcessArguments(false)
      .option(
        "--tags <tags>",
        "solo notas con todos estos tags, separados por comas",
        (value: string, previous?: string) =>
          previous === undefined ? value : `${previous},${value}`
      )
      .option("--type <tipo>", "solo notas de este tipo (inbox = capturas)")
      .option("--limit <n>", "máximo de resultados", "5")
      .option("--max-chars <n>", "máximo de caracteres en texto", maxChars)
  );
}

function parseQuery(query: string, options: SearchOptions) {
  // 013: RF-8.E1, RF-6.F1.
  if (query.trim() === "") {
    throw new UsageError("El texto de búsqueda está vacío.");
  }
  const limit = positive(options.limit, "--limit");
  const maxChars = positive(options.maxChars, "--max-chars");
  const tags = options.tags?.split(",").map(t => t.trim().normalize("NFC"));
  // 013: RF-8.E1.
  if (tags?.some(t => t === "")) {
    throw new UsageError("--tags no admite valores vacíos.");
  }
  // 013: RF-8.E1.
  if (options.type !== undefined && options.type.trim() === "") {
    throw new UsageError("--type no admite un valor vacío.");
  }
  return { request: { query, tags, type: options.type }, limit, maxChars };
}

/** `setCode` receives the exit code of a command that ran but could not answer everything. */
function buildProgram(io: BrainIO, setCode: (code: number) => void): Command {
  const program = new Command()
    .name("devbooster brain")
    .description("Buscar y leer las notas del vault")
    .exitOverride()
    .configureOutput({
      writeOut: text => io.stdout(text),
      writeErr: text => io.stderr(text),
    });

  queryCommand(program, "search", "Buscar notas", "2000").action(
    async (query: string, options: SearchOptions) => {
      const { request, limit, maxChars } = parseQuery(query, options);
      const context = await open(options, io);
      const result = await searchNotes(context.deps, await context.locate(), {
        ...request,
        access: context.access,
      });
      io.stdout(
        context.format === "json"
          ? toJson({
              schema: 1,
              results: result.hits.slice(0, limit),
              omitted: Math.max(result.hits.length - limit, 0),
              notices: result.notices,
            })
          : searchText(result, limit, maxChars)
      );
    }
  );

  queryCommand(program, "find", "Buscar y leer en una llamada", "6000").action(
    async (query: string, options: SearchOptions) => {
      const { request, limit, maxChars } = parseQuery(query, options);
      const context = await open(options, io);
      const result = await findNotes(context.deps, await context.locate(), {
        ...request,
        access: context.access,
        limit,
      });
      io.stdout(
        // 013: RF-7.H1.
        context.format === "json"
          ? toJson({ schema: 1, ...result })
          : findText(result, maxChars)
      );
    }
  );

  withAccess(
    program
      .command("read")
      .description("Leer notas por partes")
      .argument("<referencia...>", "ruta, título o alias")
  )
    .option("--section <id>", "imprimir solo esta sección")
    .option("--full", "imprimir la nota completa")
    .action(async (references: string[], options: ReadOptions) => {
      if (options.section !== undefined && options.full) {
        throw new UsageError("--section y --full no se pueden combinar.");
      }
      if (options.section !== undefined && options.section.trim() === "") {
        throw new UsageError("--section no admite un valor vacío.");
      }
      const context = await open(options, io);
      const result = await readNotes(context.deps, await context.locate(), {
        references,
        access: context.access,
        section: options.section,
        full: options.full,
      });
      if (context.format === "json") {
        io.stdout(toJson({ schema: 1, ...result }));
      } else {
        // With nothing to print, the notices go with the errors and stdout stays empty.
        if (result.notes.length > 0) {
          io.stdout(readText(result.notes, result.notices));
        }
        for (const error of result.errors) io.stderr(errorText(error));
        if (result.notes.length === 0) io.stderr(noticeText(result.notices));
      }
      if (result.errors.length > 0) setCode(1);
    });
  return program;
}

/** `args` are the arguments after `brain`. Returns the exit code. */
export async function executeBrain(
  args: string[],
  io: BrainIO
): Promise<number> {
  let code = 0;
  try {
    await buildProgram(io, value => (code = value)).parseAsync(args, {
      from: "user",
    });
    return code;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode === 0 ? 0 : 2;
    if (error instanceof UsageError || error instanceof VaultError) {
      io.stderr(`${error.message}\n`);
      return 2;
    }
    const { code: systemCode } = error as NodeJS.ErrnoException;
    if (systemCode) {
      // System messages quote the absolute path: only the code is printed.
      io.stderr(`No se pudo leer el vault (${systemCode}).\n`);
      return 2;
    }
    throw error;
  }
}

/** A reader that closes the pipe early is not a failure. */
export function ignoreBrokenPipe(stream: NodeJS.EventEmitter): void {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") throw error;
  });
}
