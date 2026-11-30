import type { Severity } from "./Finding.js";

export interface FileNamingRule {
  id: string;
  type: "file-naming";
  severity: Severity;
  include: string[];
  exclude: string[];
  patterns: string[];
}

export type Rule = FileNamingRule;

export interface CheckConfig {
  schema: 1;
  rules: Rule[];
}
