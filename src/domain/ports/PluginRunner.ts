import type { PluginRequest } from "../plugins/plugin.js";

export interface RunResult {
  stdout: string;
  status: number | null;
  signal: string | null;
  /** Why it never started. */
  startError?: string;
}

export interface PluginRunner {
  run(entry: string, request: PluginRequest): Promise<RunResult>;
}
