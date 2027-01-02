// 016-plugins-externos: a plugin is installed from a folder, checked and listed.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, type PluginOptions, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos install from a folder", () => {
  let box: Sandbox;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    for (const name of fs.readdirSync(box.base))
      if (name !== "home" && name !== "work") fs.rmSync(path.join(box.base, name), { recursive: true, force: true });
  });

  const install = (folder: string) => box.run(["plugin", "install", folder]);
  const list = () => box.run(["plugin", "list"]);
  const installed = (): string[] =>
    fs.existsSync(path.join(box.data, "registry.json")) ? Object.keys(box.registry().plugins) : [];
  const rejected = async (options: PluginOptions, folder = "source") => {
    const result = await install(box.plugin(folder, options));
    expect(result.code).toBe(2);
    expect(installed()).toEqual([]);
    return result;
  };

  it("RF-1.H1: a valid manifest is accepted", async () => {
    const result = await install(box.plugin("source"));
    expect(result.stderr).toBe("");
    expect(result.code).toBe(0);
    expect(installed()).toEqual(["demo"]);
  });

  it("RF-1.E1: a manifest without commands is rejected", async () => {
    const result = await rejected({ commands: [] });
    expect(result.all).toContain("commands");
  });

  it.each(["Demo", "1x", "a_b"])("RF-1.E2: the name %s is rejected", async name => {
    const result = await rejected({ name });
    expect(result.all).toContain("name");
  });

  it("RF-1.F1: an unknown protocol is rejected and the admitted one is named", async () => {
    const result = await rejected({ protocol: 99 });
    expect(result.all).toContain("99");
    expect(result.all).toMatch(/admit\w*.*\b1\b/i);
  });

  it("RF-1.S1: an entry outside the plugin folder is rejected", async () => {
    fs.writeFileSync(path.join(box.base, "outside.mjs"), "");
    await rejected({ entry: "../outside.mjs" });
  });

  it("RF-1.S1: a manifest that is missing is rejected", async () => {
    fs.mkdirSync(path.join(box.base, "empty"));
    const result = await install(path.join(box.base, "empty"));
    expect(result.code).toBe(2);
    expect(result.all).toContain("devbooster-plugin.json");
  });

  it("RF-2.H1: an installed plugin is listed and runs", async () => {
    await install(box.plugin("source"));
    expect((await list()).stdout).toContain("demo");
    const run = await box.run(["demo", "eco"]);
    expect(run.code).toBe(0);
    expect(run.stdout).toContain('"command":"eco"');
  });

  it("RF-2.E1: it keeps working without the source folder", async () => {
    const source = box.plugin("source");
    await install(source);
    fs.rmSync(source, { recursive: true });
    expect((await box.run(["demo", "eco"])).code).toBe(0);
  });

  it("RF-2.F1: a failing build shows its output and installs nothing", async () => {
    const source = box.plugin("source", {
      build: [["node", "-e", "console.log('boom-in-build'); process.exit(3)"]],
    });
    const result = await install(source);
    expect(result.code).toBe(1);
    expect(result.all).toContain("boom-in-build");
    expect(installed()).toEqual([]);
    expect(fs.readdirSync(path.join(box.data, "plugins"))).toEqual([]);
  });

  it("RF-2.S1: a link that leaves the repository is not followed and the plugin is rejected", async () => {
    const secret = path.join(box.base, "secret.txt");
    fs.writeFileSync(secret, "do-not-copy");
    const source = box.plugin("source");
    fs.symlinkSync(secret, path.join(source, "leak"));
    const result = await install(source);
    expect(result.code).toBe(2);
    expect(installed()).toEqual([]);
    expect(fs.readdirSync(path.join(box.data, "plugins"))).toEqual([]);
  });

  it("RF-2.S1: the build does not look for programs in the current folder", async () => {
    const marker = path.join(box.base, "ran");
    fs.writeFileSync(path.join(box.work, "sneaky"), `#!/bin/sh\ntouch '${marker}'\n`, { mode: 0o755 });
    const source = box.plugin("source", { build: [["sneaky"]] });
    const result = await box.run(["plugin", "install", source], { env: { PATH: `.:${box.env.PATH}` } });
    expect(result.code).toBe(1);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-2.E2: a plugin of a monorepo keeps the shared code of its repository", async () => {
    const repository = path.join(box.base, "mono");
    const source = box.plugin("mono/plugins/demo", {
      build: [["node", "-e", "require('fs').writeFileSync('built','1')"]],
      script: 'const { word } = await import("../../shared/word.mjs"); reply(word);',
    });
    fs.mkdirSync(path.join(repository, "shared"));
    fs.writeFileSync(path.join(repository, "shared", "word.mjs"), 'export const word = "shared-word";');
    box.git(repository, "init", "-q");
    const result = await install(source);
    expect(result.code).toBe(0);
    fs.rmSync(repository, { recursive: true });
    expect((await box.run(["demo", "eco"])).stdout).toContain("shared-word");
  });

  it("RF-2.E3: a folder outside any repository and without build is copied as it is", async () => {
    const source = box.plugin("source", { files: { "data/note.txt": "kept" }, script: 'reply(fs.readFileSync(new URL("./data/note.txt", import.meta.url), "utf8"));' });
    await install(source);
    fs.rmSync(source, { recursive: true });
    expect((await box.run(["demo", "eco"])).stdout).toContain("kept");
  });

  it("RF-7.H1: a free name is installed", async () => {
    expect((await install(box.plugin("source", { name: "growth-2" }))).code).toBe(0);
    expect(installed()).toEqual(["growth-2"]);
  });

  it("RF-7.E1: the same name from the same origin replaces the version", async () => {
    const source = box.plugin("source");
    await install(source);
    box.plugin("source", { version: "1.1.0" });
    expect((await install(source)).code).toBe(0);
    expect(box.registry().plugins.demo.version).toBe("1.1.0");
    expect(fs.readdirSync(path.join(box.data, "plugins")).length).toBeLessThanOrEqual(2);
  });

  it.each(["check", "plugin"])("RF-7.F1: the name %s is rejected", async name => {
    await rejected({ name });
  });

  it.each(["init", "validate", "git-compact", "verify-tests", "verify-other", "help", "supports", "brain", "list"])(
    "RF-7.E2: the core or reserved name %s is rejected",
    async name => {
      await rejected({ name });
    }
  );

  it("RF-7.S1: the same name from another origin is rejected and the installed one stays", async () => {
    await install(box.plugin("first"));
    const before = fs.readFileSync(path.join(box.data, "registry.json"), "utf8");
    const result = await install(box.plugin("second", { version: "9.0.0" }));
    expect(result.code).toBe(2);
    expect(fs.readFileSync(path.join(box.data, "registry.json"), "utf8")).toBe(before);
  });

  it("RF-7.E3: a plugin whose name the core now uses is not run and the list says so", async () => {
    await install(box.plugin("source", { script: 'reply("from-the-plugin");' }));
    const registry = box.registry();
    registry.plugins = { check: registry.plugins.demo };
    fs.writeFileSync(path.join(box.data, "registry.json"), JSON.stringify(registry));
    const run = await box.run(["check", "--help"]);
    expect(run.stdout).not.toContain("from-the-plugin");
    expect(run.code).toBe(0);
    expect((await list()).stdout).toMatch(/check.*núcleo/i);
  });

  it("RF-8.H1: both plugins are listed with their data", async () => {
    const first = box.plugin("one");
    const second = box.plugin("two", { name: "other", version: "2.3.4" });
    await install(first);
    await install(second);
    const { stdout, code } = await list();
    expect(code).toBe(0);
    for (const text of ["demo", "1.0.0", first, "other", "2.3.4", second, "activo"]) expect(stdout).toContain(text);
  });

  it("RF-8.E1: without plugins it says so and succeeds", async () => {
    const result = await list();
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/no hay plugins/i);
  });

  it("RF-8.F1: an unreadable registry is reported and left as it is", async () => {
    fs.mkdirSync(box.data, { recursive: true });
    const file = path.join(box.data, "registry.json");
    fs.writeFileSync(file, "{ broken");
    const result = await list();
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(file);
    expect(fs.readFileSync(file, "utf8")).toBe("{ broken");
  });

  it("RF-8.F1: a registry versioned by a Git repository does not count as installed", async () => {
    await install(box.plugin("source"));
    box.git(box.home, "init", "-q");
    box.git(box.home, "add", ".devbooster/registry.json");
    const result = await box.run(["demo", "eco"]);
    fs.rmSync(path.join(box.home, ".git"), { recursive: true });
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
  });

  it("RF-8.S1: listing runs no plugin code", async () => {
    const marker = path.join(box.base, "started");
    await install(box.plugin("source", { script: `fs.writeFileSync(${JSON.stringify(marker)}, "1"); reply("ok");` }));
    await list();
    expect(fs.existsSync(marker)).toBe(false);
  });
});
