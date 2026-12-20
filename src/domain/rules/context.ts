// 002: RF-13.H1, RF-13.E1, RF-13.F1 (one parse-error per file, unreadable files included), INV-5.
import type { Finding } from "../entities/Finding.js";
import type { AnalysisResult, CodeAnalyzer } from "../ports/CodeAnalyzer.js";
import type { ComposeParser, ComposeService } from "../ports/ComposeParser.js";
import type { FileReader } from "../ports/FileReader.js";
import type { ImportParser, ParseResult } from "../ports/ImportParser.js";
import type { ModuleResolver } from "../ports/ModuleResolver.js";
import type { PathMatcher } from "../ports/PathMatcher.js";
import type { SynthRunner } from "../ports/SynthRunner.js";

import { markFileLevel } from "./finding.js";

export interface RuleContextPorts {
  matcher: PathMatcher;
  reader?: FileReader;
  parser?: ImportParser;
  resolver?: ModuleResolver;
  analyzer?: CodeAnalyzer;
  compose?: ComposeParser;
  /** 006: how a file is named in messages (a scope prefixes its directory so errors show the path from the root). */
  displayPath?: (file: string) => string;
  /** 009: synthesizes the CDK app for the `cdk-template` rule. */
  synth?: SynthRunner;
  /** 009: directory of the scope that owns the rules, relative to the root (empty at the root). */
  scopeDir?: string;
}

export interface RuleContext {
  root: string;
  files: readonly string[];
  fileSet: ReadonlySet<string>;
  matcher: PathMatcher;
  reader: FileReader;
  parser: ImportParser;
  resolver: ModuleResolver;
  /** Reads and parses a file once per run; failures are recorded as parse-error and returned as `{ error }`. */
  parse(file: string): Promise<ParseResult>;
  /** Same contract as `parse` for the code facts; a file that fails is recorded once as parse-error. */
  analyze(file: string): Promise<AnalysisResult>;
  /** 004: reads a text file that Git lists; any failure is an error naming the file and the reason (exit 2). */
  readFile(file: string): Promise<string>;
  /** 004: services of a Compose file; the error never carries the file text. */
  compose(file: string): Promise<Record<string, ComposeService>>;
  /** 004: true when Git lists at least one file under `dir`. */
  hasDirectory(dir: string): boolean;
  /** 009: the runner of the synthesis and the directory of the scope. */
  synth?: SynthRunner;
  scopeDir: string;
  /** 006: RF-2.F1 — names a file with its path from the root, for messages. */
  show?(file: string): string;
  parseErrorFindings(): Finding[];
}

export function createRuleContext(
  ports: RuleContextPorts,
  root: string,
  files: readonly string[]
): RuleContext {
  const cache = new Map<string, ParseResult>();
  const failures = new Map<string, string>();
  const missing = (): never => {
    throw new Error(
      "Las reglas de código necesitan lector, analizador y resolvedor de módulos"
    );
  };
  // INV-5: without the ports a code rule fails loudly (RF-15.F1) instead of passing without analyzing.
  const reader = ports.reader ?? { read: missing };
  const parser = ports.parser ?? { parse: missing };
  const resolver = ports.resolver ?? { resolve: missing };
  const analyzer = ports.analyzer ?? { analyze: missing };
  const analysisCache = new Map<string, AnalysisResult>();
  const composeParser = ports.compose ?? { parse: missing };
  // RF-2.F1: inside a scope the messages name the file with its path from the root.
  const show = ports.displayPath ?? ((file: string) => file);
  const fileSet = new Set(files);

  // RF-16.H1, RF-16.E1, RF-16.F1, RF-16.S1: a declared file that is not listed, unreadable or outside the repo is an error, never a pass.
  const readFile = async (file: string): Promise<string> => {
    if (!fileSet.has(file)) {
      throw new Error(
        `El archivo ${show(file)} no está en la lista de archivos de Git (no existe o está ignorado)`
      );
    }
    try {
      return await reader.read(root, file);
    } catch (error) {
      // RF-2.F1, INV-5: a file that cannot be read is an error naming the path from the root.
      throw new Error(
        `No se pudo leer ${show(file)}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  };
  const compose = async (
    file: string
  ): Promise<Record<string, ComposeService>> => {
    const text = await readFile(file);
    try {
      return composeParser.parse(text);
    } catch {
      throw new Error(
        `No se pudieron leer los servicios del Compose ${show(file)}`
      );
    }
  };

  const parse = async (file: string): Promise<ParseResult> => {
    // RF-15.E1: one parse (and one parse-error) per file.
    const cached = cache.get(file);
    if (cached) return cached;
    let result: ParseResult;
    try {
      result = await parser.parse(file, await reader.read(root, file));
    } catch (error) {
      result = {
        error: error instanceof Error ? error.message : String(error),
      };
    }
    // RF-15.H1: a file that cannot be analyzed is recorded once as parse-error.
    if (result.error !== undefined) failures.set(file, result.error);
    cache.set(file, result);
    return result;
  };

  // 003: RF-15.H1, RF-15.E1, RF-15.F1 — facts share the single parse-error record with the import analysis.
  const analyze = async (file: string): Promise<AnalysisResult> => {
    const cached = analysisCache.get(file);
    if (cached) return cached;
    let result: AnalysisResult;
    try {
      result = await analyzer.analyze(file, await reader.read(root, file));
    } catch (error) {
      result = {
        error: error instanceof Error ? error.message : String(error),
      };
    }
    if (result.error !== undefined && !failures.has(file))
      failures.set(file, result.error);
    analysisCache.set(file, result);
    return result;
  };

  return {
    root,
    files,
    fileSet,
    matcher: ports.matcher,
    reader,
    parser,
    resolver,
    parse,
    analyze,
    readFile,
    compose,
    hasDirectory: dir => files.some(file => file.startsWith(`${dir}/`)),
    show,
    // 009: RF-5.H1 — the runner and the scope directory reach the rule.
    synth: ports.synth,
    scopeDir: ports.scopeDir ?? "",
    parseErrorFindings: () =>
      [...failures].map(([file, reason]) =>
        markFileLevel({
          rule: "parse-error",
          severity: "blocker" as const,
          file,
          line: 1,
          message: `No se pudo analizar ${show(file)}: ${reason}`,
          hint: "Corrige el archivo o exclúyelo de la regla que lo analiza.",
        })
      ),
  };
}
