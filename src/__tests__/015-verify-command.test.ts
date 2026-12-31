// 015-comprobadores-en-devbooster: `devbooster verify` hands each check its arguments and returns its exit code.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

type RunVerify = (args: string[], options?: { cwd?: string; stdio?: unknown }) => number;

// The specifier is a variable so a missing command fails an assertion, not the whole file.
const load = async (): Promise<RunVerify | undefined> => {
  const specifier = "../infrastructure/cli/commands/verify/verify";
  const module = await import(specifier).catch(() => undefined);
  return module?.runVerify as RunVerify | undefined;
};

describe("015-comprobadores-en-devbooster verify command", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-015-c-"));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const verify = async (args: string[]) => {
    const runVerify = await load();
    expect(runVerify).toBeDefined();
    const output = path.join(dir, "output");
    const fd = fs.openSync(output, "w");
    const code = runVerify!(args, { cwd: dir, stdio: ["ignore", fd, fd] });
    fs.closeSync(fd);
    return { code, output: fs.readFileSync(output, "utf8") };
  };

  it.each([
    ["tests", "Usage: devbooster verify tests"],
    ["trace", "Usage: devbooster verify trace"],
    ["scenarios", "Usage: devbooster verify scenarios"],
  ])("RF-9.H1: verify %s runs its own check", async (name, usage) => {
    const { code, output } = await verify([name, "--help"]);
    expect(output).toContain(usage);
    expect(code).toBe(0);
  });

  it("RF-9.E1: the arguments arrive as typed and the exit code comes back", async () => {
    fs.writeFileSync(path.join(dir, "a b.patch"), "diff --git a/src/a.js b/src/a.js\n--- a/src/a.js\n+++ b/src/a.js\n@@ -0,0 +1,1 @@\n+if (ok) run();\n");
    const { code, output } = await verify(["trace", "--diff", "a b.patch"]);
    expect(output).toContain("trace: FAIL");
    expect(code).toBe(1);
  });

  it("RF-9.F1: a check that does not exist fails and names the ones that do", async () => {
    const { code, output } = await verify(["nothing"]);
    expect(output).toContain("tests|trace|scenarios");
    expect(code).toBe(1);
  });
});
