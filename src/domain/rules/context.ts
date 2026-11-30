// 002: RF-13.H1, RF-13.E1, RF-13.F1 (one parse-error per file, unreadable files included), INV-5.
import type { Finding } from "../entities/Finding.js";
import type { AnalysisResult, CodeAnalyzer } from "../ports/CodeAnalyzer.js";
import type { FileReader } from "../ports/FileReader.js";
import type { ImportParser, ParseResult } from "../ports/ImportParser.js";
import type { ModuleResolver } from "../ports/ModuleResolver.js";
import type { PathMatcher } from "../ports/PathMatcher.js";

export interface RuleContextPorts {
  matcher: PathMatcher;
  reader?: FileReader;
  parser?: ImportParser;
  resolver?: ModuleResolver;
  analyzer?: CodeAnalyzer;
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
    fileSet: new Set(files),
    matcher: ports.matcher,
    reader,
    parser,
    resolver,
    parse,
    analyze,
    parseErrorFindings: () =>
      [...failures].map(([file, reason]) => ({
        rule: "parse-error",
        severity: "blocker" as const,
        file,
        line: 1,
        message: `No se pudo analizar ${file}: ${reason}`,
        hint: "Corrige el archivo o exclúyelo de la regla que lo analiza.",
      })),
  };
}
