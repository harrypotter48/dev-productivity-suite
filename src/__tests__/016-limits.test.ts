// 016-plugins-externos: nothing of a plugin stays hung or half installed. Limits shortened to seconds.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, type PluginOptions, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(60_000);

const MEGABYTE = 1024 * 1024;

const until = async (ready: () => boolean): Promise<void> => {
  for (let tries = 0; tries < 400 && !ready(); tries++) await new Promise(resolve => setTimeout(resolve, 25));
  expect(ready()).toBe(true);
};
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Starts a child that never ends, notes both process ids in `file` and never ends either. */
const hang = (file: string): string => `
const { spawn } = await import("node:child_process");
const { writeFileSync, renameSync } = await import("node:fs");
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
writeFileSync(${JSON.stringify(file + ".tmp")}, JSON.stringify([process.pid, child.pid]));
renameSync(${JSON.stringify(file + ".tmp")}, ${JSON.stringify(file)});
setInterval(() => {}, 1000);
`;
const hangingBuild = (file: string): string[][] => [["node", "--input-type=module", "-e", hang(file)]];

describe("016-plugins-externos limits", () => {
  let box: Sandbox;
  let pids: string;

  beforeAll(() => {
    box = createSandbox({ commandSeconds: 2, installSeconds: 3 });
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    for (const name of fs.readdirSync(box.base))
      if (name !== "home" && name !== "work") fs.rmSync(path.join(box.base, name), { recursive: true, force: true });
    pids = path.join(box.base, "pids");
  });
  afterEach(() => {
    if (!fs.existsSync(pids)) return;
    for (const pid of JSON.parse(fs.readFileSync(pids, "utf8")) as number[])
      if (alive(pid)) process.kill(pid, "SIGKILL");
  });

  const install = (options: PluginOptions = {}, folder = "source") =>
    box.run(["plugin", "install", box.plugin(folder, options)]);
  const installed = (): string[] =>
    fs.existsSync(path.join(box.data, "registry.json")) ? Object.keys(box.registry().plugins) : [];
  const folders = (): string[] =>
    fs.existsSync(path.join(box.data, "plugins")) ? fs.readdirSync(path.join(box.data, "plugins")) : [];
  const gone = async () => {
    const started = JSON.parse(fs.readFileSync(pids, "utf8")) as number[];
    await until(() => started.every(pid => !alive(pid)));
  };

  it("RF-15.H1: a command within the limits is untouched", async () => {
    await install({ script: 'reply("ok");' });
    expect(await box.run(["demo", "eco"])).toMatchObject({ stdout: "ok", stderr: "", code: 0 });
  });

  it("RF-15.E1: a command takes the longer time its manifest asks for", async () => {
    await install({
      commands: [{ name: "eco", description: "slow", timeoutSeconds: 20 }],
      script: 'await new Promise(done => setTimeout(done, 3000)); reply("late");',
    });
    expect(await box.run(["demo", "eco"])).toMatchObject({ stdout: "late", code: 0 });
  });

  it("RF-15.F1: a command that never ends is stopped and the limit is said", async () => {
    await install({ script: "setInterval(() => {}, 1000);" });
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(1);
    expect(run.stderr).toMatch(/demo.*límite.*2 s/);
  });

  it("RF-15.S1: the children of a stopped command die too", async () => {
    await install({ script: hang(path.join(box.base, "pids")) });
    expect((await box.run(["demo", "eco"])).code).toBe(1);
    await gone();
  });

  it("RF-15.S1: a child left by a command that answered dies too", async () => {
    await install({
      script: `${hang(path.join(box.base, "pids")).replace("setInterval(() => {}, 1000);\n", "")}reply("ok"); child.unref();`,
    });
    expect(await box.run(["demo", "eco"])).toMatchObject({ stdout: "ok", code: 0 });
    await gone();
  });

  it.each([
    [0, 0],
    [1, 1],
  ])("RF-15.E2: 10 MB plus %i bytes over both channels ends with %i", async (extra, code) => {
    const head = JSON.stringify({ protocol: 1, output: "", exitCode: 0 }).length;
    await install({
      script: `process.stderr.write("e".repeat(${MEGABYTE})); reply("o".repeat(${9 * MEGABYTE - head + extra}));`,
    });
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(code);
    if (code === 1) expect(run.stderr.slice(-300)).toMatch(/límite.*10 MB/);
    else expect(run.stdout).toHaveLength(9 * MEGABYTE - head);
  });

  it.each([
    ["SIGINT", 130],
    ["SIGTERM", 143],
  ])("RF-15.F2: %s stops the command and its children with code %i", async (signal, code) => {
    await install({ commands: [{ name: "eco", description: "slow", timeoutSeconds: 60 }], script: hang(path.join(box.base, "pids")) });
    const { child, done } = box.start(["demo", "eco"]);
    await until(() => fs.existsSync(pids));
    child.kill(signal as NodeJS.Signals);
    expect((await done).code).toBe(code);
    await gone();
  });

  it("RF-18.H1: after one install ends another one works", async () => {
    expect((await install()).code).toBe(0);
    expect((await install({ name: "other" }, "second")).code).toBe(0);
  });

  it("RF-18.F1: a second operation during an install is rejected and changes nothing", async () => {
    const started = path.join(box.base, "started");
    const release = path.join(box.base, "release");
    const source = box.plugin("source", {
      build: [["node", "-e", `const fs=require('fs');fs.writeFileSync(${JSON.stringify(started)},'');setInterval(()=>{if(fs.existsSync(${JSON.stringify(release)}))process.exit(0)},25)`]],
    });
    const first = box.start(["plugin", "install", source]);
    await until(() => fs.existsSync(started));
    const second = await install({ name: "other" }, "second");
    expect(second.code).toBe(2);
    expect(second.stderr).toMatch(/en curso/);
    expect(installed()).toEqual([]);
    fs.writeFileSync(release, "");
    expect((await first.done).code).toBe(0);
    expect(installed()).toEqual(["demo"]);
  });

  it("RF-18.E1: an install killed by force does not block the next ones, even two at once", async () => {
    const first = box.start(["plugin", "install", box.plugin("source", { build: hangingBuild(path.join(box.base, "pids")) })]);
    await until(() => fs.existsSync(pids));
    first.child.kill("SIGKILL");
    await first.done;
    const slow = { build: [["node", "-e", "setTimeout(()=>{},800)"]] };
    const both = await Promise.all([install({ ...slow, name: "one" }, "one"), install({ ...slow, name: "two" }, "two")]);
    expect(both.map(result => result.code).sort()).toEqual([0, 2]);
    expect(installed()).toHaveLength(1);
    expect(folders()).toHaveLength(1);
  });

  it("RF-19.H1: a build within the limit installs and its output is seen", async () => {
    const result = await install({ build: [["node", "-e", "console.log('building-now')"]] });
    expect(result.code).toBe(0);
    expect(result.all).toContain("building-now");
  });

  it("RF-19.F1: a build that never ends is stopped and what there was stays", async () => {
    await install();
    const before = fs.readFileSync(path.join(box.data, "registry.json"), "utf8");
    const result = await install({ version: "2.0.0", build: hangingBuild(path.join(box.base, "pids")) });
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/límite.*3 s/);
    expect(fs.readFileSync(path.join(box.data, "registry.json"), "utf8")).toBe(before);
    expect(folders()).toHaveLength(1);
  });

  it("RF-19.S1: the children of a stopped build die too", async () => {
    await install({ build: hangingBuild(path.join(box.base, "pids")) });
    await gone();
  });

  it("RF-19.S1: interrupting an install stops the build and installs nothing", async () => {
    const { child, done } = box.start(["plugin", "install", box.plugin("source", { build: hangingBuild(path.join(box.base, "pids")) })]);
    await until(() => fs.existsSync(pids));
    child.kill("SIGINT");
    expect((await done).code).toBe(130);
    await gone();
    expect(installed()).toEqual([]);
    expect(folders()).toEqual([]);
    expect((await install()).code).toBe(0);
  });
});
