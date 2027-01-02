// 001: RF-17.H1, RF-17.E1, RF-17.F1.
import { supportsCheck, supportsHelper } from "./run-helper.js";

/** `devbooster supports <name>` is answered for built-in commands and for bash helpers. */
export function isSupportsRequest(
  name: string | undefined,
  rest: string[]
): boolean {
  if (rest.length > 0 || name === undefined) return false;
  // 010: RF-4.H1, RF-4.E1. El handshake no requiere configuración del proyecto.
  return (
    name === "check" ||
    name === "run" ||
    // 015: RF-12.H1.
    supportsCheck(name) ||
    supportsHelper(name)
  );
}
