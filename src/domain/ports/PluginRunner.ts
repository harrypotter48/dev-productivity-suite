import type { PluginRequest } from "../plugins/plugin.js";

export interface RunResult {
  stdout: string;
  status: number | null;
  signal: string | null;
  /** Why DevBooster stopped it. */
  stopped?:
    | { by: "time" }
    | { by: "output" }
    | { by: "user"; code: number; signal: string };
  /** Why it never started. */
  startError?: string;
}

export interface PluginRunner {
  run(
    entry: string,
    request: PluginRequest,
    seconds: number
  ): Promise<RunResult>;
}
