// 009-cdk-template: RF-5.H1, RF-6.H1, RF-6.E1, RF-6.F1, INV-5, INV-6 — runs the synth command of the project into a temporary folder.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type {
  StackTemplate,
  SynthRequest,
  SynthResult,
  SynthRunner,
} from "../../domain/ports/SynthRunner.js";

const TAIL = 2000;
const quote = (value: string): string => `'${value.replace(/'/g, "'\\''")}'`;

interface Finished {
  code: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  tail: string;
  spawnError?: string;
}

function execute(request: SynthRequest, command: string): Promise<Finished> {
  return new Promise(resolve => {
    let tail = "";
    let timedOut = false;
    const keep = (chunk: Buffer) => {
      tail = (tail + chunk.toString("utf8")).slice(-TAIL);
    };
    // The command runs in its own process group so a timeout kills the children of the shell too.
    const child = spawn(command, {
      shell: true,
      cwd: request.root,
      detached: true,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const killGroup = () => {
      try {
        if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup();
    }, request.timeoutMs);
    child.stdout?.on("data", keep);
    child.stderr?.on("data", keep);
    child.on("error", error => {
      clearTimeout(timer);
      resolve({
        code: null,
        signal: null,
        timedOut,
        tail,
        spawnError: error.message,
      });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, timedOut, tail });
    });
  });
}

function readTemplates(dir: string): StackTemplate[] | string {
  const names = fs
    .readdirSync(dir)
    .filter(name => name.endsWith(".template.json"))
    .sort();
  if (names.length === 0) {
    return "la síntesis no generó ningún template (*.template.json)";
  }
  const templates: StackTemplate[] = [];
  for (const name of names) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    } catch {
      return `el template ${name} no es un JSON válido`;
    }
    const base = name.slice(0, -".template.json".length);
    const nested = base.endsWith(".nested");
    templates.push({
      stack: nested ? base.slice(0, -".nested".length) : base,
      nested,
      template: parsed as StackTemplate["template"],
    });
  }
  return templates;
}

export class ProcessSynthRunner implements SynthRunner {
  async synth(request: SynthRequest): Promise<SynthResult> {
    let output: string;
    try {
      output = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-cdk-"));
    } catch (error) {
      return {
        ok: false,
        cause: `no se pudo crear la carpeta temporal: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    try {
      const finished = await execute(
        request,
        `${request.command} --output ${quote(output)}`
      );
      if (finished.spawnError !== undefined) {
        return {
          ok: false,
          cause: `no se pudo ejecutar el comando: ${finished.spawnError}`,
        };
      }
      if (finished.timedOut) {
        return {
          ok: false,
          cause: `se agotó el tiempo de ${Math.round(request.timeoutMs / 1000)} s y se detuvo el comando`,
        };
      }
      if (finished.code !== 0) {
        const how =
          finished.code === null
            ? `terminó por la señal ${String(finished.signal)}`
            : `terminó con código ${finished.code}`;
        const tail = finished.tail.trim();
        return {
          ok: false,
          cause: `el comando ${how}${tail ? `: ${tail}` : ""}`,
        };
      }
      const templates = readTemplates(output);
      return typeof templates === "string"
        ? { ok: false, cause: templates }
        : { ok: true, templates };
    } finally {
      fs.rmSync(output, { recursive: true, force: true });
    }
  }
}
