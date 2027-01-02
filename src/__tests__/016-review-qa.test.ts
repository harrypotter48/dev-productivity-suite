// 016-plugins-externos: gaps found by the independent QA review.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { commandSeconds, gitTransports, installSeconds, outputBytes } from "../domain/plugins/limits";
import { createSandbox, type PluginOptions, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos QA findings", () => {
  let box: Sandbox;
  let short: Sandbox;

  beforeAll(() => {
    box = createSandbox();
    short = createSandbox({ commandSeconds: 4 });
  });
  afterAll(() => {
    box.dispose();
    short.dispose();
  });
  beforeEach(() => {
    for (const each of [box, short]) {
      fs.rmSync(each.data, { recursive: true, force: true });
      for (const name of fs.readdirSync(each.base))
        if (name !== "home" && name !== "work") fs.rmSync(path.join(each.base, name), { recursive: true, force: true });
    }
  });

  const install = (options: PluginOptions = {}, on = box, env?: Record<string, string>) =>
    on.run(["plugin", "install", on.plugin("source", options)], { env });
  const installed = (): string[] =>
    fs.existsSync(path.join(box.data, "registry.json")) ? Object.keys(box.registry().plugins) : [];
  const folder = (): string => path.join(box.data, "plugins", box.registry().plugins.demo.dir as string);

  it("RF-15.H1: the limits of the product are 5 minutes, 10 MB and 10 minutes", () => {
    expect([commandSeconds, outputBytes, installSeconds, gitTransports]).toEqual([300, 10 * 1024 * 1024, 600, "https:ssh:file"]);
  });

  it("RF-2.S1: a relative PATH finds nothing in the folder being built", async () => {
    const marker = path.join(box.base, "ran");
    const source = box.plugin("source", { build: [["sneaky"]] });
    fs.writeFileSync(path.join(source, "sneaky"), `#!/bin/sh\ntouch '${marker}'\n`, { mode: 0o755 });
    const result = await box.run(["plugin", "install", source], { env: { PATH: `.:${box.env.PATH}` } });
    expect(result.code).toBe(1);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-1.S1: an entry outside the plugin is rejected even if that file exists", async () => {
    fs.mkdirSync(path.join(box.data, "plugins"), { recursive: true });
    fs.writeFileSync(path.join(box.data, "plugins", "outside.mjs"), "");
    const result = await install({ entry: "../outside.mjs" });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("entry");
    expect(installed()).toEqual([]);
  });

  it("RF-1.S1: an installed entry that now leads outside is not run", async () => {
    await install();
    const marker = path.join(box.base, "ran");
    const outside = path.join(box.base, "outside.mjs");
    fs.writeFileSync(outside, `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(marker)}, "");`);
    fs.rmSync(path.join(folder(), "main.mjs"));
    fs.symlinkSync(outside, path.join(folder(), "main.mjs"));
    expect((await box.run(["demo", "eco"])).code).toBe(2);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-2.S1: a link that the build creates and leaves the plugin rejects it", async () => {
    const result = await install({ build: [["node", "-e", "require('fs').symlinkSync('/etc','leak')"]] });
    expect(result.code).toBe(2);
    expect(installed()).toEqual([]);
  });

  it("RF-7.S1: a build that renames the plugin is rejected", async () => {
    const rename = "const fs=require('fs');const f='devbooster-plugin.json';const m=JSON.parse(fs.readFileSync(f));m.name='check';fs.writeFileSync(f,JSON.stringify(m))";
    const result = await install({ build: [["node", "-e", rename]] });
    expect(result.code).toBe(2);
    expect(installed()).toEqual([]);
  });

  it("RF-7.E2: every command and every supports name of the core is reserved", async () => {
    const help = (await box.run(["--help"])).stdout;
    const listed = [...help.slice(help.indexOf("Commands:")).matchAll(/^ {2}([a-z][a-z-]*)/gm)].map(match => match[1]);
    expect(listed.length).toBeGreaterThan(8);
    const names = new Set([...listed, "init", "validate", "list", "supports", "code-context", "git-compact"]);
    for (const name of names) {
      const result = await install({ name });
      expect([name, result.code]).toEqual([name, 2]);
    }
  });

  it("RF-12.F2: the core answers the same with and without plugins", async () => {
    const calls = [["--help"], ["check", "--help"], ["list"], ["supports", "check"], ["supports", "nothing"], ["git"]];
    const answers = async () => {
      const results = [];
      for (const call of calls) {
        const { code, stdout, stderr } = await box.run(call);
        results.push({ code, stdout: call[0] === "--help" ? "" : stdout, stderr });
      }
      return results;
    };
    const before = await answers();
    await install();
    expect(await answers()).toEqual(before);
  });

  it("RF-12.E3: an open pipe does not make the command wait", async () => {
    await install({ script: 'reply("done");' });
    const { spawn } = await import("node:child_process");
    const { child } = box.start(["demo", "eco"]);
    child.kill("SIGKILL");
    // A pipe nobody closes: `sleep` holds it while the command runs.
    const main = child.spawnargs[1];
    const holder = spawn("sh", ["-c", `sleep 20 | '${process.execPath}' '${main}' demo eco`], {
      cwd: box.work,
      env: box.env,
      detached: true,
    });
    let stdout = "";
    holder.stdout.on("data", chunk => (stdout += chunk));
    for (let tries = 0; tries < 200 && stdout !== "done"; tries++) await new Promise(resolve => setTimeout(resolve, 25));
    process.kill(-holder.pid!, "SIGKILL");
    expect(stdout).toBe("done");
  });

  it("RF-15.E1: a manifest cannot ask for less time than the default", async () => {
    await install(
      {
        commands: [{ name: "eco", description: "slow", timeoutSeconds: 1 }],
        script: 'await new Promise(done => setTimeout(done, 1800)); reply("late");',
      },
      short
    );
    expect(await short.run(["demo", "eco"])).toMatchObject({ stdout: "late", code: 0 });
  });

  it("RF-14.F1: a valid answer followed by a failing exit is an error", async () => {
    await install({ script: 'reply("ok"); process.exitCode = 3;' });
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(1);
    expect(run.stdout).toBe("");
  });

  it.each([
    ["the entry", () => path.join(folder(), "main.mjs")],
    ["the installation folder", () => folder()],
  ])("RF-14.F1: without %s the plugin cannot start and ends with 1", async (_, target) => {
    await install();
    fs.rmSync(target(), { recursive: true });
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(1);
    expect(run.stderr).toContain("demo");
  });
});
