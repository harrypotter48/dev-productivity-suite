// 016: RF-19 and 017: RF-10 — work within the time limit of an installation, and interruptible.
import { installSeconds } from "../../domain/plugins/limits.js";
import { PluginError } from "../../domain/plugins/plugin.js";

import { interruptCode, onInterrupt } from "./interrupt.js";

export async function withLimits<T>(
  work: (stop: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const ignore = onInterrupt(signal =>
    controller.abort(
      new PluginError(
        `Interrumpido por ${signal}; queda lo que había`,
        interruptCode(signal)
      )
    )
  );
  const timer = setTimeout(
    () =>
      controller.abort(
        new PluginError(
          `Se superó el límite de ${installSeconds} s y se detuvo; queda lo que había`,
          1
        )
      ),
    installSeconds * 1000
  );
  try {
    return await work(controller.signal);
  } finally {
    clearTimeout(timer);
    ignore();
  }
}
