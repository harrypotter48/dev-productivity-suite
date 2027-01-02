export interface PluginOperations {
  /**
   * Runs one change of the installed plugins; no other may be under way.
   * `stop` is aborted, with the error to end in, by the time limit or by the user.
   */
  run<T>(work: (stop: AbortSignal) => Promise<T>): Promise<T>;
}
