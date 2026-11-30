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
}

export type AnalysisResult =
  | { facts: CodeFacts; error?: undefined }
  | { facts?: undefined; error: string };

export interface CodeAnalyzer {
  /** Extracts the facts of a source file without executing it. */
  analyze(file: string, text: string): Promise<AnalysisResult>;
}
