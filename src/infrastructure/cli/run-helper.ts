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
