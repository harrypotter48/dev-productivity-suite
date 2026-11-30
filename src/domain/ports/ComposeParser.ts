export interface ComposeService {
  /** Names of the variables of the service `environment` (list or mapping). */
  envKeys: string[];
  /** True when `env_file` points to at least one non-empty file. */
  hasEnvFile: boolean;
}

export interface ComposeParser {
  /** Rejects with a generic message: the error never includes the Compose text (INV-6). */
  parse(text: string): Record<string, ComposeService>;
}
