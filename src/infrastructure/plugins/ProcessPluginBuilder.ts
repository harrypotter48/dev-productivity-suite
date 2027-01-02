// 016: RF-2, RF-19 — the build a manifest declares: argument lists, no shell.
import path from "node:path";

import { PluginError } from "../../domain/plugins/plugin.js";
import type { PluginBuilder } from "../../domain/ports/PluginBuilder.js";

import { pluginEnvironment } from "./git.js";
import { runInGroup } from "./process-group.js";

export class ProcessPluginBuilder implements PluginBuilder {
  async build(
    commands: string[][],
    cwd: string,
    stop: AbortSignal
  ): Promise<void> {
    const env = pluginEnvironment();
    // INV-1: a relative entry of PATH would look for programs in a folder nobody chose.
    env.PATH = (env.PATH ?? "")
      .split(path.delimiter)
      .filter(folder => path.isAbsolute(folder))
      .join(path.delimiter);
    const show = (chunk: Buffer) => void process.stderr.write(chunk);
    for (const [command, ...args] of commands) {
      const result = await runInGroup({
        command,
        args,
        cwd,
        env,
        stop,
        onStdout: show,
        onStderr: show,
      });
      stop.throwIfAborted();
      const line = [command, ...args].join(" ");
      if (result.startError)
        throw new PluginError(
          `La construcción no arranca (${line}): ${result.startError}`,
          1
        );
      if (result.status !== 0)
        throw new PluginError(
          `La construcción falló (${line}) con ${result.signal ?? `código ${result.status}`}`,
          1
        );
    }
  }
}
