import type { Severity } from "./Finding.js";

export interface IgnoreEntry {
  files: string[];
  reason: string;
}

export interface RuleTestCase {
  name: string;
  /** Virtual files (path -> content); never read from or written to disk. */
  files: Record<string, string>;
  expect: Array<{ file: string; line?: number }>;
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
  /** 006: severity off in the config; the rule is kept (for `config` and notices) but never evaluated. */
  off?: boolean;
  /** 006: cases run by `test-rules`; ignored by `check`. */
  tests?: RuleTestCase[];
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

/** 009: a permission that is allowed on purpose, with the reason it must carry. */
export interface CdkAllowEntry {
  action: string;
  resource: string;
  reason: string;
}

/** 009: RF-1 — checks the template that `cdk synth` produces for the project. */
export interface CdkTemplateRule extends RuleBase {
  type: "cdk-template";
  synth?: string;
  /** Seconds the synthesis may take. */
  timeout: number;
  stackWarn: number;
  stackBlock: number;
  allow: CdkAllowEntry[];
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
  | EnvSecretsRule
  | CdkTemplateRule;

export interface CheckConfig {
  schema: 1;
  rules: Rule[];
}

/** 006: a rule as it applies to one directory, with the layer it comes from. */
export interface EffectiveRule {
  rule: Rule;
  /** `raíz`, a package directory or `preset <name>`. */
  layer: string;
  /** 008: the layer that declared the severity and reason; absent when it is `layer`. */
  severityLayer?: string;
  /** Descendant directories (relative to the scope) where another layer redefines this rule's id. */
  shadowedDirs: string[];
}

export interface ConfigScope {
  /** Directory of the config, relative to the repository root; `""` is the root. */
  dir: string;
  rules: EffectiveRule[];
}

export type ResolvedScopes =
  | { scopes: ConfigScope[]; errors?: undefined }
  | { scopes?: undefined; errors: string[] };
