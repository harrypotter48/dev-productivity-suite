// 016: RF-15, RF-19 — what the user sends to stop a plugin reaches its whole process group.
import { constants } from "node:os";

const SIGNALS: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];

export const interruptCode = (signal: NodeJS.Signals): number =>
  128 + constants.signals[signal];

/** Returns how to stop listening. */
export function onInterrupt(
  listener: (signal: NodeJS.Signals) => void
): () => void {
  for (const signal of SIGNALS) process.on(signal, listener);
  return () => {
    for (const signal of SIGNALS) process.off(signal, listener);
  };
}
