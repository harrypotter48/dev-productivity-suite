import type { ImportRef } from "./ImportParser.js";

export interface NamedFact {
  name: string;
  line: number;
}

export interface ExportFact {
  /** Exported name; `default` for default exports and the namespace (or `*`) for `export *`. */
  name: string;
  line: number;
  kind: "named" | "default" | "star";
}

export interface CodeFacts {
  directives: Array<{ value: string; line: number }>;
  calls: NamedFact[];
  news: NamedFact[];
  members: NamedFact[];
  exports: ExportFact[];
  imports: ImportRef[];
  /** 004: `const { A, B: c } = process.env` destructuring (name = the env variable). */
  envDestructures?: NamedFact[];
  /** 004: calls whose first argument is a fixed text (`settings.get("A")`). */
  stringCalls?: Array<{ name: string; arg: string; line: number }>;
  /** 004: top-level exports whose value is a literal text (`export const X = "..."`). */
  exportedLiterals?: Array<{ name: string; text: string }>;
}

export type AnalysisResult =
  | { facts: CodeFacts; error?: undefined }
  | { facts?: undefined; error: string };

export interface CodeAnalyzer {
  /** Extracts the facts of a source file without executing it. */
  analyze(file: string, text: string): Promise<AnalysisResult>;
}
