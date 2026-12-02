export interface ImportRef {
  specifier: string;
  line: number;
}

export type ParseResult =
  | { imports: ImportRef[]; error?: undefined }
  | { imports?: undefined; error: string };

export interface ImportParser {
  /** Extracts the imports of a source file without executing it. */
  parse(file: string, text: string): Promise<ParseResult>;
}
