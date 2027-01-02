// 016-plugins-externos: link, disable, remove, help and `supports`.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, writePlugin, type PluginOptions, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos manage and discover", () => {
  let box: Sandbox;
  let source: string;
  let marker: string;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    for (const name of fs.readdirSync(box.base))
      if (name !== "home" && name !== "work") fs.rmSync(path.join(box.base, name), { recursive: true, force: true });
    source = path.join(box.base, "source");
    marker = path.join(box.base, "started");
  });

  const marking = (word = "ok"): string => `fs.writeFileSync(${JSON.stringify(path.join(box.base, "started"))}, ""); reply(${JSON.stringify(word)});`;
  const install = async (options: PluginOptions = {}, ...extra: string[]) => {
    writePlugin(source, options);
    const result = await box.run(["plugin", "install", source, ...extra]);
    expect(result.code).toBe(0);
    return result;
  };
  const plugin = (...args: string[]) => box.run(["plugin", ...args]);
  const eco = () => box.run(["demo", "eco"]);
  const supports = (name = "demo") => box.run(["supports", name]);
  const help = async (): Promise<string> => {
    const result = await box.run(["--help"]);
    expect(result.code).toBe(0);
    return result.stdout;
  };
  const brokenRegistry = () => {
    fs.mkdirSync(box.data, { recursive: true });
    fs.writeFileSync(path.join(box.data, "registry.json"), "{ broken");
  };
  const oldProtocol = () => {
    const registry = box.registry();
    registry.plugins.demo.protocol = 99;
    fs.writeFileSync(path.join(box.data, "registry.json"), JSON.stringify(registry));
  };

  it("RF-3.H1: a linked plugin runs what its author changes", async () => {
    await install({ script: 'reply("one");' }, "--link");
    writePlugin(source, { script: 'reply("two");' });
    expect((await eco()).stdout).toBe("two");
    expect((await plugin("list")).stdout).toContain(source);
  });

  it("RF-3.H1: a link builds in the folder of the author", async () => {
    await install({ build: [["node", "-e", "require('fs').writeFileSync('built','')"]] }, "--link");
    expect(fs.existsSync(path.join(source, "built"))).toBe(true);
    expect((await eco()).code).toBe(0);
  });

  it("RF-3.E1: a command added to a linked manifest works without reinstalling", async () => {
    await install({}, "--link");
    writePlugin(source, { commands: [{ name: "eco", description: "a" }, { name: "new", description: "b" }] });
    expect((await box.run(["demo", "new"])).code).toBe(0);
  });

  it("RF-3.F1: a linked folder that is gone is named", async () => {
    await install({}, "--link");
    fs.rmSync(source, { recursive: true });
    const result = await eco();
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(source);
  });

  it("RF-3.S1: a linked manifest renamed to a core name or another plugin replaces neither", async () => {
    await install({ script: marking("renamed") }, "--link");
    const other = box.plugin("other", { name: "other", script: 'reply("the-other");' });
    await box.run(["plugin", "install", other]);
    writePlugin(source, { name: "check", script: marking("renamed") });
    expect((await box.run(["check", "--help"])).stdout).not.toContain("renamed");
    writePlugin(source, { name: "other", script: marking("renamed") });
    expect((await box.run(["other", "eco"])).stdout).toBe("the-other");
    expect(fs.existsSync(marker)).toBe(false);
  });

  it.each([
    ["invalid", { commands: [] }],
    ["another protocol", { protocol: 2 }],
    ["another name", { name: "renamed" }],
  ])("RF-3.F2: a linked manifest that becomes %s does not run", async (_, change) => {
    await install({ script: marking() }, "--link");
    writePlugin(source, { script: marking(), ...change });
    const result = await eco();
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/plugin\.json/);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-3.S1: a link whose build fails deletes nothing of the author", async () => {
    writePlugin(source, { build: [["node", "-e", "process.exit(1)"]] });
    expect((await plugin("install", source, "--link")).code).toBe(1);
    expect(fs.existsSync(path.join(source, "main.mjs"))).toBe(true);
    expect((await plugin("list")).stdout).toMatch(/no hay plugins/i);
  });

  it("RF-8.F2: with an unreadable registry plugins end with 2, help warns and the core goes on", async () => {
    const before = await box.run(["check", "--help"]);
    brokenRegistry();
    expect((await eco()).code).toBe(2);
    expect((await plugin("install", box.plugin("other"))).code).toBe(2);
    expect(await help()).toMatch(/aviso.*registry\.json/i);
    expect(await supports()).toMatchObject({ code: 1, stdout: "", stderr: "" });
    expect(await box.run(["check", "--help"])).toEqual(before);
  });

  it("RF-9.E4: reinstalling a disabled plugin leaves it disabled", async () => {
    await install();
    await plugin("disable", "demo");
    await install({ version: "1.1.0" });
    expect(box.registry().plugins.demo).toMatchObject({ enabled: false, version: "1.1.0" });
  });

  it("RF-10.H1: disabled and enabled again it runs", async () => {
    await install();
    expect((await plugin("disable", "demo")).code).toBe(0);
    const stopped = await eco();
    expect(stopped.code).toBe(2);
    expect(stopped.stderr).toContain("plugin enable demo");
    expect((await plugin("list")).stdout).toContain("desactivado");
    expect((await plugin("enable", "demo")).code).toBe(0);
    expect((await eco()).code).toBe(0);
  });

  it("RF-10.E1: disabling twice ends well", async () => {
    await install();
    await plugin("disable", "demo");
    expect((await plugin("disable", "demo")).code).toBe(0);
  });

  it("RF-10.F1: enabling what is not installed fails", async () => {
    expect((await plugin("enable", "demo")).code).toBe(2);
    expect((await plugin("disable", "demo")).code).toBe(2);
  });

  it("RF-10.S1: a disabled plugin runs no code, neither to run nor for supports", async () => {
    await install({ script: marking() });
    await plugin("disable", "demo");
    await eco();
    expect((await supports()).code).toBe(1);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-11.H1: removing deletes the code and keeps configuration and state", async () => {
    await install();
    await eco();
    const result = await plugin("remove", "demo");
    expect(result.code).toBe(0);
    for (const kept of ["config", "state"]) {
      expect(fs.existsSync(path.join(box.data, kept, "demo"))).toBe(true);
      expect(result.stdout).toContain(path.join(box.data, kept, "demo"));
    }
    expect(fs.readdirSync(path.join(box.data, "plugins"))).toEqual([]);
    expect((await plugin("list")).stdout).toMatch(/no hay plugins/i);
  });

  it("RF-11.E1: removing a link does not touch the folder of its author", async () => {
    await install({}, "--link");
    expect((await plugin("remove", "demo")).code).toBe(0);
    expect(fs.existsSync(path.join(source, "main.mjs"))).toBe(true);
  });

  it("RF-11.F1: removing what is not installed fails", async () => {
    expect((await plugin("remove", "demo")).code).toBe(2);
  });

  it("RF-11.S1: a name that is a path removes nothing", async () => {
    await install();
    const victim = path.join(box.home, "x");
    fs.mkdirSync(victim);
    expect((await plugin("remove", "../x")).code).toBe(2);
    expect(fs.existsSync(victim)).toBe(true);
    expect((await eco()).code).toBe(0);
  });

  it("RF-13.F2: an installed protocol that is no longer admitted asks for an update", async () => {
    await install({ script: marking() });
    oldProtocol();
    const run = await eco();
    expect(run.code).toBe(2);
    expect(run.stderr).toMatch(/actualíza/i);
    expect(await help()).toMatch(/demo.*protocolo 99/);
    expect((await supports()).code).toBe(1);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-16.H1: the help shows the active plugins and their commands, running none", async () => {
    await install({ script: marking() });
    const text = await help();
    expect(text).toContain("demo");
    expect(text).toContain("Repite lo recibido");
    expect((await box.run([])).all).toContain("Repite lo recibido");
    expect(fs.existsSync(marker)).toBe(false);
    await plugin("disable", "demo");
    expect(await help()).not.toContain("Repite lo recibido");
  });

  it("RF-16.E1: without plugins the help is the core's with the plugin management", async () => {
    const text = await help();
    expect(text).toMatch(/^ {2}plugin\b/m);
    expect(text).not.toContain("Plugins:");
  });

  it("RF-16.F1: a plugin with a broken manifest is flagged and the help still shows", async () => {
    await install({}, "--link");
    fs.writeFileSync(path.join(source, "devbooster-plugin.json"), "{");
    expect(await help()).toMatch(/demo.*no se puede cargar/);
  });

  it("RF-16.S1: control sequences of a description are shown without effect", async () => {
    await install({ commands: [{ name: "eco", description: "a\u001b[31mred\u0007" }] });
    const text = await help();
    expect(text).toContain("red");
    expect(text).not.toMatch(/[\u001b\u0007]/);
  });

  it("RF-17.H1: an active plugin is supported, running nothing of it", async () => {
    await install({ script: marking() });
    expect(await supports()).toMatchObject({ code: 0, stdout: "devbooster-supports-v1\n", stderr: "" });
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-17.E1: a disabled plugin is not", async () => {
    await install();
    await plugin("disable", "demo");
    expect(await supports()).toMatchObject({ code: 1, stdout: "", stderr: "" });
  });

  it("RF-17.F1: a plugin with a broken manifest is not", async () => {
    await install({}, "--link");
    fs.writeFileSync(path.join(source, "devbooster-plugin.json"), "{");
    expect(await supports()).toMatchObject({ code: 1, stdout: "", stderr: "" });
  });

  it("RF-17.S1: a manifest in the current folder that nobody installed is not", async () => {
    writePlugin(box.work);
    expect(await supports()).toMatchObject({ code: 1, stdout: "" });
    fs.rmSync(path.join(box.work, "devbooster-plugin.json"));
    fs.rmSync(path.join(box.work, "main.mjs"));
  });

  it("RF-18.F1: a management operation during an install is rejected", async () => {
    await install();
    const started = path.join(box.base, "started");
    const release = path.join(box.base, "release");
    const slow = box.plugin("slow", {
      name: "slow",
      build: [["node", "-e", `const fs=require('fs');fs.writeFileSync(${JSON.stringify(started)},'');setInterval(()=>{if(fs.existsSync(${JSON.stringify(release)}))process.exit(0)},25)`]],
    });
    const first = box.start(["plugin", "install", slow]);
    for (let tries = 0; tries < 400 && !fs.existsSync(started); tries++) await new Promise(resolve => setTimeout(resolve, 25));
    for (const action of ["disable", "enable", "remove"]) expect([action, (await plugin(action, "demo")).code]).toEqual([action, 2]);
    fs.writeFileSync(release, "");
    await first.done;
    expect(box.registry().plugins.demo.enabled).toBe(true);
  });
});
