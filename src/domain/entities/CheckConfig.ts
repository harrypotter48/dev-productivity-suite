import type { Severity } from "./Finding.js";

export interface IgnoreEntry {
  files: string[];
  reason: string;
}

export interface RuleBase {
  id: string;
  severity: Severity;
  exclude: string[];
  message?: string;
  hint?: string;
  adr?: string;
  /** 005: required when severity is below blocker; explains the downgrade. */
  reason?: string;
  /** 005: optional date (YYYY-MM-DD) after which the downgrade is reported as expired. */
  until?: string;
  /** 005: hides findings of this rule in some files, with a reason. */
  ignore?: IgnoreEntry[];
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

export interface WorkspaceDepsRule extends RuleBase {
  type: "workspace-deps";
  packageGroups: string[];
  internalPrefixes: string[];
  sourceDirs: string[];
  excludeDirs: string[];
}

export interface EnvironmentConfig {
  name: string;
  compose: string;
  example?: string;
  aliasesColumn?: string;
  services: Record<string, string>;
  allowEnvFile: boolean;
}

/** Shared by the four env-* rules; each rule uses the keys it needs. */
export interface EnvConfig {
  manifest: string;
  columns: string[];
  delimiter: string;
  applicationValues?: string[];
  sourceDirs: string[];
  readers: string[];
  excludeDirs: string[];
  environments: EnvironmentConfig[];
  placeholderPrefixes: string[];
  detectSecretLikeValues: boolean;
  mirror?: { file: string; exportName: string };
}

export interface EnvDeclaredRule extends RuleBase, EnvConfig {
  type: "env-declared";
}
export interface EnvMirrorRule extends RuleBase, EnvConfig {
  type: "env-mirror";
}
export interface EnvDeliveryRule extends RuleBase, EnvConfig {
  type: "env-delivery";
}
export interface EnvSecretsRule extends RuleBase, EnvConfig {
  type: "env-secrets";
}

export type Rule =
  | FileNamingRule
  | FolderStructureRule
  | ImportBoundariesRule
  | ForbiddenCodeRule
  | RequiredCodeRule
  | WorkspaceDepsRule
  | EnvDeclaredRule
  | EnvMirrorRule
  | EnvDeliveryRule
  | EnvSecretsRule;

export interface CheckConfig {
  schema: 1;
  rules: Rule[];
}
