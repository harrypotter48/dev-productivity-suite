// 016-plugins-externos: `devbooster <plugin> <command>` runs the plugin in its own process.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, type PluginOptions, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos run a command", () => {
  let box: Sandbox;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    fs.rmSync(path.join(box.base, "source"), { recursive: true, force: true });
  });

  const install = async (options: PluginOptions = {}) => {
    const result = await box.run(["plugin", "install", box.plugin("source", options)]);
    expect(result.all).not.toMatch(/error/i);
    expect(result.code).toBe(0);
  };
  const request = (stdout: string) => JSON.parse(stdout) as Record<string, unknown>;

  it("RF-12.H1: it receives the command, the arguments and its folders", async () => {
    await install();
    const run = await box.run(["demo", "eco", "a", "b"]);
    expect(run.code).toBe(0);
    const got = request(run.stdout);
    expect(got).toEqual({
      protocol: 1,
      command: "eco",
      args: ["a", "b"],
      cwd: box.work,
      configDir: path.join(box.data, "config", "demo"),
      stateDir: path.join(box.data, "state", "demo"),
    });
    expect(fs.statSync(got.configDir as string).isDirectory()).toBe(true);
    expect(fs.statSync(got.stateDir as string).isDirectory()).toBe(true);
  });

  it("RF-12.E1: arguments arrive unchanged", async () => {
    await install();
    const args = ["two words", 'a"b', "'", "--help", "", "--", "-x=1"];
    expect(request((await box.run(["demo", "eco", ...args])).stdout).args).toEqual(args);
  });

  it("RF-12.E2: it sees the environment and the invoked DevBooster launches it", async () => {
    await install({ script: 'reply(String(process.env.PLUGIN_PROBE));' });
    fs.mkdirSync(path.join(box.work, ".devbooster"), { recursive: true });
    fs.writeFileSync(path.join(box.work, ".devbooster", "config.yaml"), "version: 0.0.1\n");
    const run = await box.run(["demo", "eco"], { env: { PLUGIN_PROBE: "seen" } });
    fs.rmSync(path.join(box.work, ".devbooster"), { recursive: true });
    expect(run.stdout).toBe("seen");
    expect(run.code).toBe(0);
  });

  it("RF-12.F1: an undeclared command names the available ones", async () => {
    await install();
    const run = await box.run(["demo", "nope"]);
    expect(run.code).toBe(2);
    expect(run.stderr).toContain("eco");
  });

  it("RF-12.S1: arguments are text, not shell", async () => {
    await install();
    const victim = path.join(box.work, "victim");
    fs.writeFileSync(victim, "x");
    const run = await box.run(["demo", "eco", "; rm victim"]);
    expect(request(run.stdout).args).toEqual(["; rm victim"]);
    expect(fs.existsSync(victim)).toBe(true);
  });

  it("RF-12.E3: what arrives through a pipe is not handed over", async () => {
    await install({ script: 'reply(JSON.stringify(request));' });
    const run = await box.run(["demo", "eco"], { input: "piped-secret" });
    expect(run.code).toBe(0);
    expect(run.stdout).not.toContain("piped-secret");
  });

  it.each([
    [["demo"], 2],
    [["demo", "--help"], 0],
  ])("RF-12.E4: %j lists the commands of the plugin", async (args, code) => {
    await install({ commands: [{ name: "eco", description: "Repite lo recibido" }] });
    const run = await box.run(args as string[]);
    expect(run.code).toBe(code);
    expect(run.all).toContain("eco");
    expect(run.all).toContain("Repite lo recibido");
  });

  it("RF-12.F2: a name of neither the core nor a plugin answers as without plugins", async () => {
    const before = await box.run(["nothing-here", "x"]);
    await install();
    const after = await box.run(["nothing-here", "x"]);
    expect(after).toEqual(before);
    expect(after.code).toBe(1);
  });

  it("RF-13.H1: the text is shown and the code is 0", async () => {
    await install({ script: 'reply("hello\\n");' });
    const run = await box.run(["demo", "eco"]);
    expect(run).toMatchObject({ stdout: "hello\n", stderr: "", code: 0 });
  });

  it("RF-13.E1: a large answer with code 3 survives a closed pipe", async () => {
    await install({ script: 'reply("x".repeat(2 * 1024 * 1024), 3);' });
    const whole = await box.run(["demo", "eco"]);
    expect(whole.stdout).toHaveLength(2 * 1024 * 1024);
    expect(whole.code).toBe(3);
    const { child, done } = box.start(["demo", "eco"]);
    child.stdout!.once("data", () => child.stdout!.destroy());
    const cut = await done;
    expect(cut.code).toBe(3);
    expect(cut.stderr).not.toMatch(/EPIPE/);
  });

  it("RF-13.F1: warnings are seen and do not break the answer", async () => {
    await install({ script: 'process.stderr.write("careful\\n"); reply("done");' });
    const run = await box.run(["demo", "eco"]);
    expect(run).toMatchObject({ stdout: "done", code: 0 });
    expect(run.stderr).toContain("careful");
  });

  it("RF-14.H1: the plugin's own error keeps its message and code", async () => {
    await install({ script: 'reply("cannot do that\\n", 1);' });
    const run = await box.run(["demo", "eco"]);
    expect(run).toMatchObject({ stdout: "cannot do that\n", code: 1 });
  });

  it("RF-14.E1: an empty answer is not a success", async () => {
    await install({ script: "process.exit(0);" });
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(1);
    expect(run.stderr).toContain("demo");
  });

  it("RF-14.F1: death by a signal names it", async () => {
    await install({ script: 'process.kill(process.pid, "SIGKILL");' });
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(1);
    expect(run.stderr).toContain("demo");
    expect(run.stderr).toContain("SIGKILL");
  });

  it.each([
    ['{"protocol":1,"output":"x","exitCode":0,"extra":1}'],
    ['{"protocol":1,"output":7,"exitCode":0}'],
    ['{"protocol":1,"output":"x","exitCode":"0"}'],
    ['{"protocol":1,"output":"x","exitCode":256}'],
    ['{"protocol":2,"output":"x","exitCode":0}'],
    ["not json"],
  ])("RF-14.S1: the answer %s is rejected", async answer => {
    await install({ script: `process.stdout.write(${JSON.stringify(answer)});` });
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("demo");
  });
});
