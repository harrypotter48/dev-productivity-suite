import { runCLI } from "./DevBoosterCLI.js";
import type { CheckCommandPorts } from "./commands/check/check.js";

const stubs = {} as never;
const checkPorts = {} as CheckCommandPorts;

describe("001-devbooster-check-core", () => {
  describe("exit codes of commander errors", () => {
    let stderr: jest.SpyInstance;
    beforeEach(() => {
      stderr = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
      process.exitCode = undefined;
    });
    afterEach(() => {
      stderr.mockRestore();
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
      const out = jest.spyOn(process.stdout, "write").mockImplementation(() => true);
      await runCLI(["--version"], stubs, stubs, stubs, checkPorts);
      out.mockRestore();
      expect(process.exitCode ?? 0).toBe(0);
    });
  });
});
