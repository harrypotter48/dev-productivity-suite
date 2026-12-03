// 008-check-debt B2 — acciones de commander inalcanzables de `code context` y `git compact` (RF-5, RF-6).
// Los IDs RF-n.Xk son los de specs/changes/008-check-debt/spec.md.
import { readFileSync } from "node:fs";
import path from "node:path";
import { runCLI } from "../infrastructure/cli/DevBoosterCLI.js";
import type { CheckCommandPorts } from "../infrastructure/cli/commands/check/check.js";
import { runCompact } from "../infrastructure/cli/commands/git/compact.js";
import { runContext } from "../infrastructure/cli/commands/code/context.js";

const stubs = {} as never;
const checkPorts = {} as CheckCommandPorts;
const source = (rel: string): string => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("008-check-debt", () => {
  describe("commander declarations", () => {
    const realStdout = process.stdout.write;
    const realStderr = process.stderr.write;
    let captured = "";
    beforeEach(() => {
      captured = "";
      process.stdout.write = ((chunk: string | Uint8Array) => {
        captured += String(chunk);
        return true;
      }) as typeof process.stdout.write;
      process.stderr.write = (() => true) as typeof process.stderr.write;
      process.exitCode = undefined;
    });
    afterEach(() => {
      process.stdout.write = realStdout;
      process.stderr.write = realStderr;
      process.exitCode = undefined;
    });

    it("RF-5.H1: devbooster --help lists code and git", async () => {
      await runCLI(["--help"], stubs, stubs, stubs, checkPorts);
      expect(captured).toMatch(/^\s+code\b/m);
      expect(captured).toMatch(/^\s+git\b/m);
    });

    it("RF-5.E1: code --help and git --help list context and compact", async () => {
      await runCLI(["code", "--help"], stubs, stubs, stubs, checkPorts);
      expect(captured).toContain("context");
      captured = "";
      await runCLI(["git", "--help"], stubs, stubs, stubs, checkPorts);
      expect(captured).toContain("compact");
    });

    it("RF-5.F1: DevBoosterCLI has no action that calls the helpers with no arguments", () => {
      const text = source("src/infrastructure/cli/DevBoosterCLI.ts");
      expect(text).not.toMatch(/runContext\(\s*\[\s*\]\s*\)/);
      expect(text).not.toMatch(/runCompact\(\s*\[\s*\]\s*\)/);
    });
  });

  describe("main still attends the two commands", () => {
    const realLog = console.log;
    let logged: string[] = [];
    beforeEach(() => {
      logged = [];
      console.log = (...args: unknown[]) => void logged.push(args.join(" "));
      process.exitCode = undefined;
    });
    afterEach(() => {
      console.log = realLog;
      process.exitCode = undefined;
    });

    it("RF-6.H1: main intercepts code context and git compact before commander", () => {
      const text = source("src/main.ts");
      expect(text).toMatch(/group === "code" && action === "context"\) return runContext\(rest\)/);
      expect(text).toMatch(/group === "git" && action === "compact"\) return runCompact\(rest\)/);
    });

    it("RF-6.E1: git compact --help prints its usage", () => {
      runCompact(["--help"]);
      expect(logged.join("\n")).toContain("devbooster git compact");
    });

    it("RF-6.F1: code context without arguments keeps the usage exit code (2)", () => {
      const realStdout = process.stdout.write;
      const realStderr = process.stderr.write;
      process.stdout.write = (() => true) as typeof process.stdout.write;
      process.stderr.write = (() => true) as typeof process.stderr.write;
      try {
        runContext([]);
      } finally {
        process.stdout.write = realStdout;
        process.stderr.write = realStderr;
      }
      expect(process.exitCode).toBe(2);
    });
  });
});
