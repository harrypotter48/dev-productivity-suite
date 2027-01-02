// 016: RF-15, RF-19 — what the user sends to stop a plugin reaches its whole process group.
import { constants } from "node:os";

// RF-19.S1: `SIGQUIT` is Ctrl+\\, which the terminal sends to DevBooster's group alone.
const SIGNALS: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"];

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
