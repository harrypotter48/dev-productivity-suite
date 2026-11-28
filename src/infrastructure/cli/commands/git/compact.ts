import { runHelper } from "../../run-helper.js";

export function runCompact(args: string[]): void {
  if (args[0] === "--help" || args[0] === "-h") {
    console.log("Uso: devbooster git compact <log|diff|status> [args]");
    return;
  }
  runHelper("git-compact", args);
}
