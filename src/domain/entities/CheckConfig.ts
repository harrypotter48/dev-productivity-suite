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

export interface ForbidSpec {
  call?: string[];
  new?: string[];
  member?: string[];
  directive?: string[];
  export?: Array<"star" | "default">;
}

export interface ForbiddenCodeRule extends RuleBase {
  type: "forbidden-code";
  include: string[];
  forbid: ForbidSpec;
}

export interface RequireSpec {
  directive?: string;
  exports?: string;
  import?: string[];
  call?: string[];
}

export interface RequiredCodeRule extends RuleBase {
  type: "required-code";
  include: string[];
  require: RequireSpec;
}

export type Rule =
  | FileNamingRule
  | FolderStructureRule
  | ImportBoundariesRule
  | ForbiddenCodeRule
  | RequiredCodeRule;

export interface CheckConfig {
  schema: 1;
  rules: Rule[];
}
