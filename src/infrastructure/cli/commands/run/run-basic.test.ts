import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import nodeProcess from "node:process";

import { loadCheckConfig } from "../../../config/CheckConfigLoader.js";
import { ConfigResolver } from "../../../config/ConfigResolver.js";
import { runCLI } from "../../DevBoosterCLI.js";
import { isSupportsRequest } from "../../supports.js";

const configPath = ".devbooster/config.yaml";
const tasks = ["build", "lint", "typecheck"] as const;

describe("011-run-basic-tasks", () => {
  const cwd = process.cwd();
  const temp = nodeProcess.env.TMPDIR;
  const originalCode = process.exitCode;
  const originalOut = process.stdout.write;
  const originalErr = process.stderr.write;
  let root: string;
  let logs: string;
  let stdout: string;
  let stderr: string;

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-basic-")));
    logs = path.join(root, "logs");
    fs.mkdirSync(logs);
    fs.mkdirSync(path.join(root, ".devbooster"));
    nodeProcess.env.TMPDIR = logs;
    process.chdir(root);
    process.exitCode = undefined;
    stdout = "";
    stderr = "";
    process.stdout.write = ((chunk: string) => {
      stdout += chunk;
      return true;
    }) as typeof process.stdout.write;
    process.stderr.write = ((chunk: string) => {
      stderr += chunk;
      return true;
    }) as typeof process.stderr.write;
  });

  afterEach(() => {
    process.stdout.write = originalOut;
    process.stderr.write = originalErr;
    process.exitCode = originalCode;
    process.chdir(cwd);
    if (temp === undefined) delete nodeProcess.env.TMPDIR;
    else nodeProcess.env.TMPDIR = temp;
    fs.rmSync(root, { recursive: true, force: true });
  });

  function configure(entries: Record<string, string[]>, rules = "") {
    const yaml = Object.entries(entries).map(([task, command]) => "  " + task + ": " + JSON.stringify(command));
    fs.writeFileSync(configPath, ["schema: 1", "run:", ...yaml, rules].join("\n"));
  }

  function nodeCommand(source: string, ...args: string[]): string[] {
    return [process.execPath, "-e", source, "--", ...args];
  }

  async function run(task: string, ...args: string[]) {
    const unused = {} as never;
    await runCLI(["run", task, ...args], unused, unused, unused, unused);
    return process.exitCode ?? 0;
  }

  function fullLog(task: string) {
    const entry = fs.readdirSync(logs, { recursive: true }).map(String)
      .find(log => path.basename(log) === task + ".log");
    expect(entry).toBeDefined();
    return fs.readFileSync(path.join(logs, entry!), "utf8");
  }

  it.each(tasks)("RF-1.H1/RF-1.S1/RF-2.H1: selects %s and emits a single success line", async task => {
    const source = "console.log(JSON.stringify(process.argv.slice(1))); console.error('Tests: 5 passed');";
    const commands = Object.fromEntries(tasks.map(name => [name, nodeCommand(source, name)]));
    configure(commands);
    const args = ["file with spaces.ts", "--filter=$HOME;literal"];

    expect(await run(task, "--", ...args)).toBe(0);
    expect(stdout).toMatch(new RegExp("^ok " + task + " · \\d+\\.\\d+s\\n$"));
    expect(stderr).toBe("");
    expect(fullLog(task)).toBe(JSON.stringify([task, ...args]) + "\nTests: 5 passed\n");
  });

  it("RF-1.E1: accepts an independent task declaration", async () => {
    configure({ lint: nodeCommand("console.log('lint ran')") });

    expect(await run("lint")).toBe(0);
    expect(fullLog("lint")).toBe("lint ran\n");
  });

  it.each(tasks)("RF-1.F1: requires run.%s even with a package script", async task => {
    const writesMarker = "require('node:fs').writeFileSync('started', '')";
    configure({ test: nodeCommand(writesMarker) });
    fs.writeFileSync("package.json", JSON.stringify({ scripts: { [task]: "node runner.cjs" } }));
    fs.writeFileSync("runner.cjs", writesMarker);

    expect(await run(task)).toBe(2);
    expect(stderr).toContain(configPath);
    expect(stderr).toContain("run." + task);
    expect(stdout).toBe("");
    expect(fs.existsSync("started")).toBe(false);
    expect(fs.readdirSync(logs)).toEqual([]);
  });

  it("RF-1.F2: rejects an unsupported task and names the supported tasks", async () => {
    expect(await run("deploy")).toBe(2);
    for (const task of ["deploy", "test", ...tasks]) expect(stderr).toContain(task);
    expect(stdout).toBe("");
  });

  it.each([
    ["build", "Error: compilation failed", "Error: compilation failed"],
    ["lint", "/project/main.ts\n  3:4  error  Unexpected any  no-explicit-any", "/project/main.ts:3:4  error  Unexpected any"],
    ["typecheck", "src/main.ts(2,7): error TS2322: Type mismatch", "src/main.ts(2,7): error TS2322: Type mismatch"],
  ])("RF-3.F1: reports %s diagnostics and preserves status and log", async (task, output, diagnostic) => {
    configure({ [task]: nodeCommand("console.log('context'); console.error(process.argv[1]); process.exitCode = 7;", output) });

    expect(await run(task)).toBe(7);
    expect(stdout).toBe("");
    expect(stderr).toContain(diagnostic);
    const logPath = stderr.match(/^exit 7 · log: (.+)$/m)?.[1];
    expect(logPath && path.isAbsolute(logPath)).toBe(true);
    expect(path.basename(logPath!)).toBe(task + ".log");
    expect(fs.readFileSync(logPath!, "utf8")).toBe("context\n" + output + "\n");
  });

  it("RF-3.E1: shows the first 40 unique clean diagnostics", async () => {
    configure({
      build: nodeCommand("for (let i = 1; i <= 41; i++) { console.error('\x1b[31mError: item ' + i + '\x1b[0m'); console.error('Error: item ' + i); } process.exitCode = 7;"),
    });

    expect(await run("build")).toBe(7);
    expect(stderr.split("\n").slice(0, 40)).toEqual(
      Array.from({ length: 40 }, (_, index) => "Error: item " + (index + 1)),
    );
    expect(stderr.split("\n")).toHaveLength(42);
    expect(stderr).not.toContain("\x1b");
    expect(fullLog("build")).toContain("\x1b[31mError: item 41\x1b[0m");
  });

  it("RF-4.H1: retains the handshake and test count", async () => {
    configure({ test: nodeCommand("console.log('Tests: 5 passed')") });

    expect(isSupportsRequest("run", [])).toBe(true);
    expect(await run("test")).toBe(0);
    expect(stdout).toMatch(/^ok test · 5 passed · \d+\.\d+s\n$/);
  });

  it("RF-4.E1: both rules readers accept a basic task alongside rules", async () => {
    configure({ build: nodeCommand("throw Error('must not run')") }, [
      "rules:", "  - id: naming", "    type: file-naming", "    include: [\"src/**\"]", "    patterns: [\"*.ts\"]",
    ].join("\n"));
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
    expect(fs.readdirSync(logs)).toEqual([]);
  });
});
