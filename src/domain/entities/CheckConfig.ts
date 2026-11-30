import type { Severity } from "./Finding.js";

export interface RuleBase {
  id: string;
  severity: Severity;
  exclude: string[];
  message?: string;
  hint?: string;
  adr?: string;
}

export interface FileNamingRule extends RuleBase {
  type: "file-naming";
  include: string[];
  patterns: string[];
}

export interface FolderStructureRule extends RuleBase {
  type: "folder-structure";
  folders: string[];
  require: string[];
}

export interface ImportBoundariesRule extends RuleBase {
  type: "import-boundaries";
  from: string[];
  to: string[];
  except: string[];
}

export type Rule = FileNamingRule | FolderStructureRule | ImportBoundariesRule;

export interface CheckConfig {
  schema: 1;
  rules: Rule[];
}
