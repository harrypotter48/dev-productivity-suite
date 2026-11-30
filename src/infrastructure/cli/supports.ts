import { supportsHelper } from "./run-helper.js";

/** `devbooster supports <name>` is answered for built-in commands and for bash helpers. */
export function isSupportsRequest(name: string | undefined, rest: string[]): boolean {
  if (rest.length > 0 || name === undefined) return false;
  return name === "check" || supportsHelper(name);
}
