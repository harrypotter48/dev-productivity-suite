// 016: RF-18, RF-19 — one change at a time, within a time limit and interruptible.
// RF-18.E1, RF-18.F1, RF-19.F1.
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { installSeconds } from "../../domain/plugins/limits.js";
import { PluginError } from "../../domain/plugins/plugin.js";
import type { PluginOperations } from "../../domain/ports/PluginOperations.js";

import { dataFolder } from "./FileSystemPluginStore.js";
import { interruptCode, onInterrupt } from "./interrupt.js";

/** Longer than any change may take: a lock this old was left behind. */
const STALE_MS = 15 * 60 * 1000;

const busy = () =>
  new PluginError("Hay otra operación de plugins en curso; espera a que acabe");

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
};

export class FileSystemPluginOperations implements PluginOperations {
  constructor(private readonly base = dataFolder()) {}

  async run<T>(work: (stop: AbortSignal) => Promise<T>): Promise<T> {
    const release = await this.lock();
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
      await release();
    }
  }

  /**
   * The highest numbered file of `lock/` rules. Each is created whole and exclusively,
   * so taking the next number is something only one process achieves.
   */
  private async lock(): Promise<() => Promise<void>> {
    const folder = path.join(this.base, "lock");
    await fs.mkdir(folder, { recursive: true });
    const numbers = async () =>
      (await fs.readdir(folder)).filter(name => /^\d+$/.test(name)).map(Number);
    const highest = Math.max(0, ...(await numbers()));
    if (highest > 0 && !(await this.isFree(path.join(folder, `${highest}`))))
      throw busy();

    const mine = highest + 1;
    const file = path.join(folder, `${mine}`);
    const temporary = path.join(
      folder,
      `tmp-${randomBytes(8).toString("hex")}`
    );
    await fs.writeFile(
      temporary,
      JSON.stringify({ pid: process.pid, time: Date.now() })
    );
    try {
      await fs.link(temporary, file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw busy();
      throw error;
    } finally {
      await fs.rm(temporary, { force: true });
    }
    const now = await numbers();
    if (Math.max(...now) > mine) {
      await fs.rm(file, { force: true });
      throw busy();
    }
    for (const old of now.filter(each => each < mine))
      await fs.rm(path.join(folder, `${old}`), { force: true });

    return async () => {
      await fs.writeFile(temporary, JSON.stringify({ done: true }));
      await fs.rename(temporary, file);
    };
  }

  private async isFree(file: string): Promise<boolean> {
    let held: { done?: boolean; pid?: number; time?: number };
    try {
      held = JSON.parse(await fs.readFile(file, "utf8")) as typeof held;
    } catch (error) {
      // Gone: someone else is taking the next one.
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      return true;
    }
    return (
      held.done === true ||
      typeof held.pid !== "number" ||
      !isAlive(held.pid) ||
      Date.now() - (held.time ?? 0) > STALE_MS
    );
  }
}
