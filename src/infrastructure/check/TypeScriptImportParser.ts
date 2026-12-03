// 002: RF-8.H1, RF-8.E1, RF-8.F1 (import forms), RF-7.S1 (comments and strings are not imports), RF-13.H1, RF-13.S1 (broken or hostile source).
import type {
  ImportParser,
  ParseResult,
} from "../../domain/ports/ImportParser.js";

import {
  collectImports,
  describeFailure,
  parseSource,
} from "./typescript-source.js";
import { loadTypeScript } from "./typescript.js";

export class TypeScriptImportParser implements ImportParser {
  async parse(file: string, text: string): Promise<ParseResult> {
    const ts = await loadTypeScript();
    try {
      const parsed = parseSource(ts, file, text);
      // RF-13.H1: syntax errors carry their line.
      if (parsed.error !== undefined) return { error: parsed.error };
      return { imports: collectImports(ts, parsed.source) };
    } catch (error) {
      return { error: describeFailure(error) };
    }
  }
}
