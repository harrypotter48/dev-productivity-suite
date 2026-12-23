export interface VaultSources {
  /** Value of --vault. */
  flag?: string;
  /** Value of DEVBOOSTER_VAULT. */
  env?: string;
  /** Home directory holding .config/devbooster/brain.yaml. */
  homeDir: string;
}

/** Real path of the vault root from the first declared source. Scaffolding: 012-brain T2. */
export async function locateVault(_sources: VaultSources): Promise<string> {
  return "";
}
