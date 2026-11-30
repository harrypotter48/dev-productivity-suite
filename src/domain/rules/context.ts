// 002: RF-13.H1, RF-13.E1, RF-13.F1 (one parse-error per file, unreadable files included), INV-5.
import type { Finding } from "../entities/Finding.js";
import type { FileReader } from "../ports/FileReader.js";
import type { ImportParser, ParseResult } from "../ports/ImportParser.js";
import type { ModuleResolver } from "../ports/ModuleResolver.js";
import type { PathMatcher } from "../ports/PathMatcher.js";

export interface RuleContextPorts {
  matcher: PathMatcher;
  reader?: FileReader;
  parser?: ImportParser;
  resolver?: ModuleResolver;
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
  parseErrorFindings(): Finding[];
}

export function createRuleContext(ports: RuleContextPorts, root: string, files: readonly string[]): RuleContext {
  const cache = new Map<string, ParseResult>();
  const failures = new Map<string, string>();
  const missing = (): never => {
    throw new Error("Las reglas de código necesitan lector, analizador y resolvedor de módulos");
  };
  const reader = ports.reader ?? { read: missing };
  const parser = ports.parser ?? { parse: missing };
  const resolver = ports.resolver ?? { resolve: missing };

  const parse = async (file: string): Promise<ParseResult> => {
    const cached = cache.get(file);
    if (cached) return cached;
    let result: ParseResult;
    try {
      result = await parser.parse(file, await reader.read(root, file));
    } catch (error) {
      result = { error: error instanceof Error ? error.message : String(error) };
    }
    if (result.error !== undefined) failures.set(file, result.error);
    cache.set(file, result);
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
