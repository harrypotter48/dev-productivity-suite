// 006: RF-15.H1, RF-15.E1 (list rules), RF-15.F1 (anything else is exit 2).
import { RULE_CATALOG } from "../../../../domain/rules/catalog.js";
import type { CheckIO } from "../check/check.js";

const USAGE = "Uso: devbooster list rules [--format text|json]";

/** `args` are the arguments after `list`. Returns the exit code. */
export function executeList(args: string[], io: CheckIO): number {
  const [what, ...rest] = args;
  if (what !== "rules") {
    io.stderr(`${USAGE}\n`);
    return 2;
  }
  let format = "text";
  if (rest.length > 0) {
    if (
      rest.length !== 2 ||
      rest[0] !== "--format" ||
      !["text", "json"].includes(rest[1])
    ) {
      io.stderr(`${USAGE}\n`);
      return 2;
    }
    format = rest[1];
  }
  if (format === "json") {
    io.stdout(
      JSON.stringify(
        RULE_CATALOG.map(({ type, description }) => ({ type, description })),
        null,
        2
      ) + "\n"
    );
    return 0;
  }
  const width = Math.max(...RULE_CATALOG.map(entry => entry.type.length));
  io.stdout(
    RULE_CATALOG.map(
      entry => `${entry.type.padEnd(width)}  ${entry.description}`
    ).join("\n") + "\n"
  );
  return 0;
}
