import { runCLI } from "./DevBoosterCLI.js";
import type { CheckCommandPorts } from "./commands/check/check.js";

const stubs = {} as never;
const checkPorts = {} as CheckCommandPorts;

describe("001-devbooster-check-core", () => {
  describe("exit codes of commander errors", () => {
    const realStderr = process.stderr.write;
    const realStdout = process.stdout.write;
    beforeEach(() => {
      process.stderr.write = (() => true) as typeof process.stderr.write;
      process.stdout.write = (() => true) as typeof process.stdout.write;
      process.exitCode = undefined;
    });
    afterEach(() => {
      process.stderr.write = realStderr;
      process.stdout.write = realStdout;
      process.exitCode = undefined;
    });

    it("D4: an invalid option on check gives exit 2", async () => {
      await runCLI(["check", "--bogus"], stubs, stubs, stubs, checkPorts);
      expect(process.exitCode).toBe(2);
    });

    it("D4: an invalid option on create keeps exit 1", async () => {
      await runCLI(["create", "project", "--bogus"], stubs, stubs, stubs, checkPorts);
      expect(process.exitCode).toBe(1);
    });

    it("D4: --version keeps exit 0", async () => {
      await runCLI(["--version"], stubs, stubs, stubs, checkPorts);
      expect(process.exitCode ?? 0).toBe(0);
    });
  });
});
