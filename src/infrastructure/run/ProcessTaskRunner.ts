import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, open } from "node:fs/promises";
import { constants, tmpdir } from "node:os";
import path from "node:path";

import type {
  RunTask,
  TaskResult,
  TaskRunner,
} from "../../domain/ports/TaskRunner.js";

type Exit = Pick<TaskResult, "code" | "error">;

// 010: RF-1.F1, INV-1, INV-2, INV-3. Invocación directa y captura íntegra en disco.
function spawnFailure(error: NodeJS.ErrnoException): Exit {
  const code =
    error.code === "ENOENT"
      ? 127
      : error.code === "EACCES" || error.code === "EPERM"
        ? 126
        : 1;
  return { code, error: error.message };
}

function runProcess(
  cwd: string,
  command: string,
  args: readonly string[],
  logFd: number
): Promise<Exit> {
  return new Promise(resolve => {
    const child = spawn(command, args, {
      cwd,
      stdio: ["ignore", logFd, logFd],
    });
    let failure: Exit | undefined;
    child.once("error", (error: NodeJS.ErrnoException) => {
      failure = spawnFailure(error);
    });
    child.once("close", (code, signal) => {
      if (failure) resolve(failure);
      else if (signal)
        resolve({
          code: 128 + constants.signals[signal],
          error: `señal ${signal}`,
        });
      else resolve({ code: code ?? 1 });
    });
  });
}

export class ProcessTaskRunner implements TaskRunner {
  async execute(
    task: RunTask,
    cwd: string,
    command: string,
    args: readonly string[]
  ): Promise<TaskResult> {
    const start = performance.now();
    const seconds = () => (performance.now() - start) / 1000;
    let logPath: string | undefined;
    let exit: Exit | undefined;
    try {
      const tempRoot = process.env.TMPDIR || tmpdir();
      const dir = await mkdtemp(path.resolve(tempRoot, "devbooster-run-"));
      const target = path.join(dir, `${task}.log`);
      const log = await open(target, "wx", 0o600);
      logPath = target;
      try {
        exit = await runProcess(cwd, command, args, log.fd);
      } finally {
        await log.close();
      }
      return { ...exit, logPath, durationSeconds: seconds() };
    } catch (error) {
      return {
        code: exit?.code || 1,
        error: error instanceof Error ? error.message : String(error),
        logPath,
        durationSeconds: seconds(),
      };
    }
  }

  async *readLog(logPath: string): AsyncIterable<string> {
    let fragments: string[] = [];
    for await (const chunk of createReadStream(logPath, { encoding: "utf8" })) {
      const lines = String(chunk).split("\n");
      const first = lines[0];
      fragments.push(first);
      if (lines.length === 1) continue;
      yield fragments.join("");
      yield* lines.slice(1, -1);
      fragments = [lines[lines.length - 1]];
    }
    if (fragments.length) yield fragments.join("");
  }
}
