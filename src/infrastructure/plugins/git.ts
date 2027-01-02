// 016: INV-1 — Git for plugins: no shell, no hooks, no `fsmonitor`, no inherited `GIT_*` and never from the current folder's repository.
import { execFile } from "node:child_process";

const SAFE = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false"];

export function pluginEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env))
    if (!key.startsWith("GIT_") || key === "GIT_SSH" || key === "GIT_SSH_COMMAND")
      env[key] = value;
  return env;
}

export function git(
  folder: string,
  args: string[]
): Promise<{ status: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) =>
    execFile(
      "git",
      [...SAFE, ...args],
      {
        cwd: folder,
        env: pluginEnvironment(),
        maxBuffer: 64 * 1024 * 1024,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        if (error && typeof error.code !== "number") reject(error);
        else
          resolve({
            status: error ? (error.code as number) : 0,
            stdout,
            stderr,
          });
      }
    )
  );
}
