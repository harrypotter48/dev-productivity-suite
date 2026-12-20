import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import nodeProcess from "node:process";

import { ConfigResolver } from "../../../config/ConfigResolver.js";
import { loadCheckConfig } from "../../../config/CheckConfigLoader.js";
import { runCLI } from "../../DevBoosterCLI.js";
import { isSupportsRequest } from "../../supports.js";
import type { CheckCommandPorts } from "../check/check.js";

const configPath = ".devbooster/config.yaml";
const fixtureRules = `rules:
  - id: naming
    type: file-naming
    include: ["src/**"]
    patterns: ["*.ts"]
`;

describe("010-run-test", () => {
  const originalCwd = process.cwd();
  const originalTemp = nodeProcess.env.TMPDIR;
  const originalOut = process.stdout.write;
  const originalErr = process.stderr.write;
  const originalCode = process.exitCode;
  let root: string;
  let temp: string;
  let stdout: string;
  let stderr: string;

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-run-spec-")));
    temp = path.join(root, "temp");
    fs.mkdirSync(temp);
    fs.mkdirSync(path.join(root, ".devbooster"));
    nodeProcess.env.TMPDIR = temp;
    process.chdir(root);
    process.exitCode = undefined;
    stdout = "";
    stderr = "";
    process.stdout.write = ((text: string) => {
      stdout += text;
      return true;
    }) as typeof process.stdout.write;
    process.stderr.write = ((text: string) => {
      stderr += text;
      return true;
    }) as typeof process.stderr.write;
  });

  afterEach(() => {
    process.stdout.write = originalOut;
    process.stderr.write = originalErr;
    process.exitCode = originalCode;
    process.chdir(originalCwd);
    if (originalTemp === undefined) delete nodeProcess.env.TMPDIR;
    else nodeProcess.env.TMPDIR = originalTemp;
    fs.rmSync(root, { recursive: true, force: true });
  });

  function configure(command: string[], extra = "") {
    fs.writeFileSync(configPath, `schema: 1\nrun:\n  test: ${JSON.stringify(command)}\n${extra}`);
  }

  function configureNode(script: string) {
    fs.writeFileSync("runner.cjs", script);
    configure([process.execPath, "runner.cjs"]);
  }

  async function run(args = ["test"]) {
    const stubs = {} as never;
    const checkPorts = {} as CheckCommandPorts;
    await runCLI(["run", ...args], stubs, stubs, stubs, checkPorts);
    return process.exitCode ?? 0;
  }

  function failureLog(exitCode: number): string {
    const footer = new RegExp(`^exit ${exitCode} · log: (.+)$`, "m");
    expect(stderr).toMatch(footer);
    const [, log] = stderr.match(footer)!;
    expect(path.isAbsolute(log)).toBe(true);
    return log;
  }

  it("RF-1.H1/RF-2.H1: executes the declared command and saves both streams on success", async () => {
    configureNode(`console.log('fixture stdout');
console.error('Test Suites: 2 passed, 2 total');
console.error('Tests: 128 passed, 128 total');`);

    expect(await run()).toBe(0);
    expect(stdout).toMatch(/^ok test · 128 passed · \d+\.\d+s\n$/);
    expect(stderr).toBe("");
    const logs = fs.readdirSync(temp, { recursive: true }).map(String);
    const log = logs.find(entry => path.basename(entry) === "test.log");
    expect(log).toBeDefined();
    expect(fs.readFileSync(path.join(temp, log!), "utf8")).toBe(
      "fixture stdout\nTest Suites: 2 passed, 2 total\nTests: 128 passed, 128 total\n"
    );
  });

  it("RF-1.H1: forwards scoped arguments literally and runs from the project directory", async () => {
    configureNode(`const assert = require('node:assert/strict');
assert.deepEqual(process.argv.slice(2), [${JSON.stringify("src/a b.test.ts")}, ${JSON.stringify("--grep=$HOME;literal")}]);
assert.equal(process.cwd(), ${JSON.stringify(root)});`);

    expect(await run(["test", "--", "src/a b.test.ts", "--grep=$HOME;literal"])).toBe(0);
    expect(stdout).toMatch(/^ok test · \d+\.\d+s\n$/);
  });

  it("RF-1.E1: a package script alone does not configure test", async () => {
    fs.writeFileSync("package.json", JSON.stringify({ scripts: { test: "node runner.cjs" } }));
    fs.writeFileSync("runner.cjs", "require('node:fs').writeFileSync('started', '')");

    expect(await run()).toBe(2);
    expect(stderr).toContain(configPath);
    expect(stderr).toContain("test");
    expect(stdout).toBe("");
    expect(fs.existsSync("started")).toBe(false);
  });

  it("RF-1.F1: gives a clear failure when the executable is missing", async () => {
    configure([path.join(root, "missing-runner")]);

    expect(await run()).toBe(127);
    expect(stderr).toContain("missing-runner");
    failureLog(127);
    expect(stdout).toBe("");
  });

  it("RF-1.S1: rejects another task even when a script of that name exists", async () => {
    configureNode("require('node:fs').writeFileSync('started', '')");
    fs.writeFileSync("package.json", JSON.stringify({ scripts: { build: "node runner.cjs" } }));

    expect(await run(["build"])).toBe(2);
    expect(stderr).toContain("build");
    expect(fs.existsSync("started")).toBe(false);
  });

  it.each([
    ["Tests: 0 passed, 0 total", "0 passed · "],
    [" Test Files  2 passed (2)\n      Tests  8 passed (8)", "8 passed · "],
    ["=== 3 passed, 2 skipped in 0.10s ===", "3 passed · "],
    ["test result: ok. 5 passed; 0 failed; 0 ignored", "5 passed · "],
    ["ok  example.com/project  0.100s", ""],
  ])("RF-2.E1: reports only a reliable test count for %s", async (line, count) => {
    configureNode(`console.log(${JSON.stringify(line)});`);

    expect(await run()).toBe(0);
    expect(stdout).toMatch(new RegExp(`^ok test · ${count}\\d+\\.\\d+s\\n$`));
    expect(stderr).toBe("");
  });

  it("RF-2.F1: a passing count does not override a nonzero exit", async () => {
    configureNode("console.log('Tests: 2 passed, 2 total'); process.exitCode = 7;");

    expect(await run()).toBe(7);
    expect(stdout).toBe("");
    failureLog(7);
  });

  it.each([
    "FAIL src/suite.test.ts",
    " ❯ src/suite.test.ts (2 tests | 1 failed)",
    "FAILED tests/test_sample.py::test_sample - assert 1 == 2",
    "--- FAIL: TestSample (0.00s)",
    "test tests::sample ... FAILED",
    "src/sample.ts(1,2): error TS2322: Type 'string' is not assignable",
    "  1:2  error  Unexpected console statement  no-console",
    "ERROR generic diagnostic",
  ])("RF-3.H1/RF-3.F1: extracts %s and keeps the exit code", async diagnostic => {
    configureNode(`console.log('unrelated progress');
console.error(${JSON.stringify(diagnostic)});
process.exitCode = 3;`);

    expect(await run()).toBe(3);
    expect(stderr).toContain(diagnostic.trim());
    expect(stderr).not.toContain("unrelated progress");
    expect(fs.readFileSync(failureLog(3), "utf8")).toContain("unrelated progress");
    expect(stdout).toBe("");
  });

  it("RF-3.E1: shows the first 40 distinct diagnostics and retains each complete log", async () => {
    configureNode(`for (let index = 1; index <= 41; index++) {
  console.error('\x1b[31mError: diagnostic ' + index + '\x1b[0m');
  console.error('Error: diagnostic ' + index);
}
process.exitCode = 7;`);

    expect(await run()).toBe(7);
    const firstLog = failureLog(7);
    const firstContents = fs.readFileSync(firstLog, "utf8");
    expect(stderr.split("\n").filter(line => line.startsWith("Error:"))).toEqual(
      Array.from({ length: 40 }, (_, index) => `Error: diagnostic ${index + 1}`)
    );
    expect(stderr).not.toContain("\x1b");
    expect(firstContents).toContain("\x1b[31mError: diagnostic 41\x1b[0m");

    stderr = "";
    expect(await run()).toBe(7);
    expect(failureLog(7)).not.toBe(firstLog);
    expect(fs.readFileSync(firstLog, "utf8")).toBe(firstContents);
  });

  it("RF-4.H1/RF-4.E1: advertises run independently of repository configuration", () => {
    expect(isSupportsRequest("run", [])).toBe(true);
    expect(isSupportsRequest("run", ["test"])).toBe(false);
    expect(isSupportsRequest("test", [])).toBe(false);
  });

  it("RF-1: shared config keeps check rules available without executing test", async () => {
    configure([path.join(root, "missing-runner")], fixtureRules);
    const resolver = new ConfigResolver({
      files: { root: async () => root, list: async () => [configPath] },
      reader: { read: async (base, file) => fs.readFileSync(path.join(base, file), "utf8") },
      toolVersion: "1.2.0",
    });

    const direct = await loadCheckConfig(root, root);
    expect(direct.errors).toBeUndefined();
    expect(direct.config?.rules[0].id).toBe("naming");
    const resolved = await resolver.resolve(root, root);
    expect(resolved.errors).toBeUndefined();
    expect(resolved.scopes?.[0].rules[0].rule.id).toBe("naming");
    expect(fs.readdirSync(temp)).toEqual([]);
  });
});
