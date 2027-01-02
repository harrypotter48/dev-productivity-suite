// 016: a process of a plugin runs in a group of its own, so that nothing it started outlives it.
// RF-15.S1, RF-19.S1.
import { spawn } from "node:child_process";

export interface GroupOptions {
  command: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  input?: string;
  /** Aborting it kills the group. */
  stop?: AbortSignal;
  onStdout(chunk: Buffer): void;
  onStderr(chunk: Buffer): void;
}

export interface GroupResult {
  status: number | null;
  signal: NodeJS.Signals | null;
  startError?: string;
}

/** What a process that already left its group can keep the pipes open. */
const DRAIN_MS = 1000;

export function runInGroup(options: GroupOptions): Promise<GroupResult> {
  return new Promise(resolve => {
    const child = spawn(options.command, options.args, {
      cwd: options.cwd,
      env: options.env,
      detached: true,
      stdio: "pipe",
    });
    const killGroup = () => {
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // The group is already gone.
      }
    };
    let drain: NodeJS.Timeout | undefined;
    if (options.stop?.aborted) killGroup();
    else options.stop?.addEventListener("abort", killGroup, { once: true });
    child.stdout.on("data", options.onStdout);
    child.stderr.on("data", options.onStderr);
    child.stdin.on("error", () => undefined);
    child.stdin.end(options.input ?? "");
    const done = (result: GroupResult) => {
      options.stop?.removeEventListener("abort", killGroup);
      resolve(result);
    };
    child.on("error", error =>
      done({ status: null, signal: null, startError: error.message })
    );
    child.on("exit", () => {
      killGroup();
      drain = setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
      }, DRAIN_MS);
    });
    child.on("close", (status, signal) => {
      clearTimeout(drain);
      done({ status, signal });
    });
  });
}
