import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { constants } from "node:os";
import { fileURLToPath } from "node:url";

export type Helper = "git-compact" | "code-context";

function helperPath(name: Helper): string {
  return fileURLToPath(
    new URL(`../../../lib/commands/${name}`, import.meta.url)
  );
}

export function supportsHelper(name: string): boolean {
  return (
    (name === "git-compact" || name === "code-context") &&
    existsSync(helperPath(name))
  );
}

export function runHelper(name: Helper, args: string[]): void {
  const result = spawnSync("bash", [helperPath(name), ...args], {
    stdio: "inherit",
  });
  if (result.error) {
    console.error("devbooster: " + result.error.message);
    process.exitCode =
      (result.error as NodeJS.ErrnoException).code === "ENOENT" ? 127 : 1;
  } else {
    process.exitCode =
      result.status ??
      (result.signal ? 128 + constants.signals[result.signal] : 1);
  }
}

/** 015: the checks of `devbooster verify`; each one is a script of its own. */
const CHECKS: Record<string, string> = {
  tests: "check-frozen-tests.mjs",
  trace: "check-branch-trace.mjs",
  scenarios: "check-scenarios.mjs",
};

export function checkScript(name: string): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(CHECKS, name)) return undefined;
  return fileURLToPath(
    new URL(`../../../lib/commands/verify/${CHECKS[name]}`, import.meta.url)
  );
}

/** 015: RF-12.H1 — `verify-<check>` is answered only if its script exists. */
export function supportsCheck(name: string): boolean {
  if (!name.startsWith("verify-")) return false;
  const script = checkScript(name.slice("verify-".length));
  return script !== undefined && existsSync(script);
}
