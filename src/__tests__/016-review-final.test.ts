// 016-plugins-externos: findings of the QA review of the Git and management blocks.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, writePlugin, type PluginOptions, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos final review findings", () => {
  let box: Sandbox;
  let mono: string;
  let url: string;
  let source: string;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    for (const name of fs.readdirSync(box.home)) fs.rmSync(path.join(box.home, name), { recursive: true, force: true });
    for (const name of fs.readdirSync(box.base))
      if (name !== "home" && name !== "work") fs.rmSync(path.join(box.base, name), { recursive: true, force: true });
    mono = path.join(box.base, "mono");
    url = `file://${mono}`;
    source = path.join(box.base, "source");
    fs.mkdirSync(mono);
    box.git(mono, "init", "-q", "-b", "main");
  });

  const release = (version: string, options: PluginOptions = {}, tag = `demo-v${version}`): void => {
    writePlugin(mono, { version, ...options });
    box.git(mono, "add", "-A");
    box.git(mono, "commit", "-q", "--allow-empty", "-m", "work");
    if (tag) box.git(mono, "tag", "-f", tag);
  };
  const plugin = (...args: string[]) => box.run(["plugin", ...args]);
  const installed = (): boolean => fs.existsSync(path.join(box.data, "registry.json"));

  it.each(["../x", "/etc"])("RF-4.S1: the subfolder %s is refused for leaving the repository", async subfolder => {
    release("1.0.0");
    const result = await plugin("install", url, "--path", subfolder, "--ref", "main");
    expect(result.stderr).toMatch(/sale del repositorio/);
  });

  it("RF-4.S1: no hook of any kind runs while downloading", async () => {
    release("1.0.0");
    const marker = path.join(box.base, "ran");
    const hooks = path.join(box.home, "template", "hooks");
    fs.mkdirSync(hooks, { recursive: true });
    for (const hook of ["reference-transaction", "post-index-change", "post-checkout"])
      fs.writeFileSync(path.join(hooks, hook), `#!/bin/sh\ntouch '${marker}'\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(box.home, ".gitconfig"), `[init]\n\ttemplateDir = ${path.join(box.home, "template")}\n`);
    expect((await plugin("install", url)).code).toBe(0);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-9.E4: an update leaves a disabled plugin disabled", async () => {
    release("1.0.0");
    await plugin("install", url);
    await plugin("disable", "demo");
    release("1.1.0");
    expect((await plugin("update", "demo")).code).toBe(0);
    expect(box.registry().plugins.demo).toMatchObject({ enabled: false, version: "1.1.0" });
  });

  it("RF-4.H1: an SSH host alias without a user is a Git source", async () => {
    const marker = path.join(box.base, "used");
    const ssh = path.join(box.base, "my-ssh");
    fs.writeFileSync(ssh, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(box.home, ".gitconfig"), `[core]\n\tsshCommand = ${ssh}\n`);
    const result = await plugin("install", "myalias:owner/mono.git", "--path", "plugins/demo", "--ref", "main");
    expect(result.code).toBe(1);
    expect(fs.existsSync(marker)).toBe(true);
  });

  it("RF-9.S1: a tag that was never installed is not said to have moved", async () => {
    release("1.0.0");
    release("1.0.0", { script: 'reply("later");' }, "");
    await plugin("install", url, "--ref", "main");
    const result = await plugin("update", "demo");
    expect(result.code).toBe(0);
    expect(result.all).not.toMatch(/otro commit/);
  });

  it("RF-5.S1: the tag given by its full name is compared with the manifest too", async () => {
    release("1.0.0", {}, "demo-v2.0.0");
    expect((await plugin("install", url, "--ref", "refs/tags/demo-v2.0.0")).code).toBe(2);
    expect(installed()).toBe(false);
  });

  it("RF-5.H1: only the name is read from the main branch", async () => {
    release("1.0.0");
    release("2.0.0", { protocol: 2 }, "");
    expect((await plugin("install", url)).code).toBe(0);
    expect(box.registry().plugins.demo.version).toBe("1.0.0");
  });

  it("RF-9.E3: a linked plugin is told to be linked again", async () => {
    writePlugin(source);
    await plugin("install", source, "--link");
    const result = await plugin("update", "demo");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(`plugin install ${source} --link`);
  });

  it("RF-3.H1: a linked plugin is judged by the protocol its manifest has now", async () => {
    writePlugin(source);
    await plugin("install", source, "--link");
    const registry = box.registry();
    registry.plugins.demo.protocol = 99;
    fs.writeFileSync(path.join(box.data, "registry.json"), JSON.stringify(registry));
    expect((await box.run(["demo", "eco"])).code).toBe(0);
  });

  it("RF-11.S1: a name that is a path removes nothing of the data folder", async () => {
    writePlugin(source);
    await plugin("install", source);
    const victim = path.join(box.data, "x");
    fs.mkdirSync(victim);
    expect((await plugin("remove", "../x")).code).toBe(2);
    expect(fs.existsSync(victim)).toBe(true);
  });

  it("RF-3.S1: a linked plugin renamed to `check` leaves `check` answering as before", async () => {
    const before = await box.run(["check", "--help"]);
    writePlugin(source);
    await plugin("install", source, "--link");
    writePlugin(source, { name: "check" });
    expect(await box.run(["check", "--help"])).toEqual(before);
  });

  it("RF-6.F1: a missing credential fails at once, not at the time limit", async () => {
    const ssh = path.join(box.base, "denied-ssh");
    fs.writeFileSync(ssh, "#!/bin/sh\nexit 255\n", { mode: 0o755 });
    fs.writeFileSync(path.join(box.home, ".gitconfig"), `[core]\n\tsshCommand = ${ssh}\n`);
    const result = await plugin("install", "git@example.test:r.git", "--ref", "main");
    expect(result.code).toBe(1);
    expect(result.stderr).not.toMatch(/límite/);
  });
});
