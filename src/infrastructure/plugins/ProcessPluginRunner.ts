// 016: RF-12 — the plugin gets the request on its standard input, never the terminal nor what was piped.
import type { PluginRequest } from "../../domain/plugins/plugin.js";
import type {
  PluginRunner,
  RunResult,
} from "../../domain/ports/PluginRunner.js";

import { runInGroup } from "./process-group.js";

export class ProcessPluginRunner implements PluginRunner {
  async run(entry: string, request: PluginRequest): Promise<RunResult> {
    const output: Buffer[] = [];
    const result = await runInGroup({
      command: process.execPath,
      args: [entry],
      cwd: request.cwd,
      env: process.env,
      input: JSON.stringify(request),
      onStdout: chunk => void output.push(chunk),
      onStderr: chunk => void process.stderr.write(chunk),
    });
    return { ...result, stdout: Buffer.concat(output).toString("utf8") };
  }
}
