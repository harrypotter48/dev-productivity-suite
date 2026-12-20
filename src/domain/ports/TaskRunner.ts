export const runTasks = ["test", "build", "lint", "typecheck"] as const;
export type RunTask = (typeof runTasks)[number];

export interface TaskResult {
  code: number;
  durationSeconds: number;
  logPath?: string;
  error?: string;
}

export interface TaskRunner {
  execute(
    task: RunTask,
    cwd: string,
    command: string,
    args: readonly string[]
  ): Promise<TaskResult>;
  readLog(logPath: string): AsyncIterable<string>;
}
