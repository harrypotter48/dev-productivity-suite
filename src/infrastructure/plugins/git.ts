// 016: INV-1 — Git for plugins: no shell, no hooks, no `fsmonitor`, no inherited `GIT_*` and never from the current folder's repository.
import { gitTransports } from "../../domain/plugins/limits.js";
import { PluginError } from "../../domain/plugins/plugin.js";

import { runInGroup } from "./process-group.js";

const SAFE = [
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "core.fsmonitor=false",
  "-c",
  "core.askPass=",
];

export function pluginEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env))
    if (!key.startsWith("GIT_") || key === "GIT_SSH" || key === "GIT_SSH_COMMAND")
      env[key] = value;
  return env;
}

/** RF-6: Git answers with what it has configured, or fails; it never asks. */
function silentEnvironment(): NodeJS.ProcessEnv {
  const env = pluginEnvironment();
  env.GIT_TERMINAL_PROMPT = "0";
  env.GIT_ALLOW_PROTOCOL = gitTransports;
  env.GCM_INTERACTIVE = "never";
  env.SSH_ASKPASS_REQUIRE = "never";
  delete env.SSH_ASKPASS;
  if (!env.GIT_SSH && !env.GIT_SSH_COMMAND)
    env.GIT_SSH_COMMAND = "ssh -oBatchMode=yes";
  return env;
}

export async function git(
  folder: string,
  args: string[],
  stop?: AbortSignal
): Promise<{ status: number; stdout: string; stderr: string }> {
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  const result = await runInGroup({
    command: "git",
    args: [...SAFE, ...args],
    cwd: folder,
    env: silentEnvironment(),
    stop,
    onStdout: chunk => void stdout.push(chunk),
    onStderr: chunk => void stderr.push(chunk),
  });
  stop?.throwIfAborted();
  if (result.startError)
    throw new PluginError(`Git no arranca: ${result.startError}`, 1);
  return {
    status: result.status ?? 1,
    stdout: Buffer.concat(stdout).toString("utf8"),
    stderr: Buffer.concat(stderr).toString("utf8"),
  };
}
