import { runHelper } from "../../run-helper.js";

export function runContext(args: string[]): void {
  if (args[0] === "--help" || args[0] === "-h") {
    console.log("Uso: devbooster code context find <symbol> [path]");
    return;
  }
  runHelper("code-context", args);
}
