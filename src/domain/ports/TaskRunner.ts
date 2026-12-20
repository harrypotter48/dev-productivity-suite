export interface TaskResult {
  code: number;
  durationSeconds: number;
  logPath?: string;
  error?: string;
}

export interface TaskRunner {
  execute(
    cwd: string,
    command: string,
    args: readonly string[]
  ): Promise<TaskResult>;
  readLog(logPath: string): AsyncIterable<string>;
}
