// 016: RF-12 — the plugin gets the request on its standard input, never the terminal nor what was piped.
// RF-15.E2, RF-15.F1, RF-15.F2.
import { outputBytes } from "../../domain/plugins/limits.js";
import type { PluginRequest } from "../../domain/plugins/plugin.js";
import type {
  PluginRunner,
  RunResult,
} from "../../domain/ports/PluginRunner.js";

import { interruptCode, onInterrupt } from "./interrupt.js";
import { runInGroup } from "./process-group.js";

export class ProcessPluginRunner implements PluginRunner {
  async run(
    entry: string,
    request: PluginRequest,
    seconds: number
  ): Promise<RunResult> {
    const controller = new AbortController();
    let stopped: RunResult["stopped"];
    const stop = (reason: NonNullable<RunResult["stopped"]>) => {
      stopped ??= reason;
      controller.abort();
    };
    // RF-15: both channels count, and nothing past the limit is kept or shown.
    let size = 0;
    const within = (take: (chunk: Buffer) => void) => (chunk: Buffer) => {
      size += chunk.length;
      if (size > outputBytes) stop({ by: "output" });
      else take(chunk);
    };
    const output: Buffer[] = [];
    const ignore = onInterrupt(signal =>
      stop({ by: "user", signal, code: interruptCode(signal) })
    );
    const timer = setTimeout(() => stop({ by: "time" }), seconds * 1000);
    try {
      const result = await runInGroup({
        command: process.execPath,
        args: [entry],
        cwd: request.cwd,
        env: process.env,
        input: JSON.stringify(request),
        stop: controller.signal,
        onStdout: within(chunk => void output.push(chunk)),
        onStderr: within(chunk => void process.stderr.write(chunk)),
      });
      return {
        ...result,
        stopped,
        stdout: Buffer.concat(output).toString("utf8"),
      };
    } finally {
      clearTimeout(timer);
      ignore();
    }
  }
}
