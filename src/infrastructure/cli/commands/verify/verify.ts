// 015-comprobadores-en-devbooster: RF-9.H1 — `devbooster verify tests|trace|scenarios`.
import { spawnSync, type StdioOptions } from "node:child_process";
import fs from "node:fs";
import { constants } from "node:os";
import { fileURLToPath } from "node:url";

const CHECKS: Record<string, string> = {
  tests: "check-frozen-tests.mjs",
  trace: "check-branch-trace.mjs",
  scenarios: "check-scenarios.mjs",
};
const USAGE = "Uso: devbooster verify <tests|trace|scenarios> [args]\n";

export interface VerifyOptions {
  cwd?: string;
  stdio?: StdioOptions;
}

/** RF-9.E1: the script gets the arguments as typed and its exit code is the answer. */
export function runVerify(args: string[], options: VerifyOptions = {}): number {
  const [name = "", ...rest] = args;
  if (!Object.prototype.hasOwnProperty.call(CHECKS, name)) {
    // RF-9.F1: an unknown check never passes. Help asked for goes to stdout, as in the other commands.
    const help = name === "--help" || name === "-h";
    const channel = help ? 1 : 2;
    const target = Array.isArray(options.stdio)
      ? options.stdio[channel]
      : undefined;
    fs.writeSync(typeof target === "number" ? target : channel, USAGE);
    return help ? 0 : 1;
  }
  const script = fileURLToPath(
    new URL(
      `../../../../../lib/commands/verify/${CHECKS[name]}`,
      import.meta.url
    )
  );
  const result = spawnSync(process.execPath, [script, ...rest], {
    cwd: options.cwd,
    stdio: options.stdio ?? "inherit",
  });
  // INV-1: a check that could not run is never a pass.
  if (result.error) {
    console.error("devbooster: " + result.error.message);
    return 1;
  }
  return (
    result.status ??
    (result.signal ? 128 + constants.signals[result.signal] : 1)
  );
}
