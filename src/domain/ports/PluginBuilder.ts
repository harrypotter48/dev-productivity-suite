export interface PluginBuilder {
  /** Runs each command in `cwd`, without a shell, showing its output. */
  build(
    commands: string[][],
    cwd: string,
    stop: AbortSignal
  ): Promise<void>;
}
