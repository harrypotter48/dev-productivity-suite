// 015-comprobadores-en-devbooster: RF-9.H1 — `devbooster verify tests|trace|scenarios`.
import { spawnSync, type StdioOptions } from "node:child_process";
import fs from "node:fs";
import { constants } from "node:os";
import path from "node:path";

import {
  pinnedSupports,
  runPinnedVersion,
  type PinnedContext,
} from "../../../version/run-pinned-version.js";
import { checkScript } from "../../run-helper.js";
import { isSupportsRequest } from "../../supports.js";

const USAGE = "Uso: devbooster verify <tests|trace|scenarios> [args]\n";

export interface VerifyOptions {
  cwd?: string;
  stdio?: StdioOptions;
}

/** RF-9.E1: the script gets the arguments as typed and its exit code is the answer. */
export function runVerify(args: string[], options: VerifyOptions = {}): number {
  const [name = "", ...rest] = args;
  const script = checkScript(name);
  if (script === undefined) {
    // RF-9.F1: an unknown check never passes. Help asked for goes to stdout, as in the other commands.
    const help = name === "--help" || name === "-h";
    const channel = help ? 1 : 2;
    const target = Array.isArray(options.stdio)
      ? options.stdio[channel]
      : undefined;
    fs.writeSync(typeof target === "number" ? target : channel, USAGE);
    return help ? 0 : 1;
  }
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

/** `--root` as the checker reads it: options go in pairs. `scenarios` has none. */
function checkedRoot(name: string, rest: string[], cwd: string) {
  if (name === "scenarios") return undefined;
  for (let index = 0; index < rest.length; index += 2)
    if (rest[index] === "--root" && rest[index + 1])
      return path.resolve(cwd, rest[index + 1]);
  return undefined;
}

/** RF-11.H1: the version the checked project pins runs the check. */
export async function runVerifyCommand(
  args: string[],
  context: PinnedContext
): Promise<number> {
  const [name = "", ...rest] = args;
  // RF-8.H1: help needs no version of the project.
  const help = rest.length === 1 && ["--help", "-h"].includes(rest[0]);
  if (checkScript(name) !== undefined && !help) {
    const code = await runPinnedVersion(["verify", ...args], {
      ...context,
      pinDir: checkedRoot(name, rest, context.cwd),
    });
    if (code !== undefined) return code;
  }
  return runVerify(args, { cwd: context.cwd, stdio: context.stdio });
}

/** RF-12.H1: the `verify` checks depend on the version the project pins; the rest of the answers do not. */
export async function supportsInProject(
  name: string,
  context: PinnedContext
): Promise<boolean> {
  if (!isSupportsRequest(name, [])) return false;
  return !name.startsWith("verify-") || pinnedSupports(name, context);
}
