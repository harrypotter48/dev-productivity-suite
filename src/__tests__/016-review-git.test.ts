// 016-plugins-externos: findings of the security review of the Git block.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { pluginEnvironment } from "../infrastructure/plugins/git";
import { createSandbox, writePlugin, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos Git review findings", () => {
  let box: Sandbox;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    for (const name of fs.readdirSync(box.home)) fs.rmSync(path.join(box.home, name), { recursive: true, force: true });
    for (const name of fs.readdirSync(box.base))
      if (name !== "home" && name !== "work") fs.rmSync(path.join(box.base, name), { recursive: true, force: true });
  });

  const installed = (): boolean => fs.existsSync(path.join(box.data, "registry.json"));

  it.each([
    "https::https://ghp_s3cret@example.test/r.git",
    " https://ghp_s3cret@example.test/r.git",
    "owner:s3cret@example.test:r.git",
  ])("RF-6.S1: %j is rejected without showing its secret", async origin => {
    const result = await box.run(["plugin", "install", origin, "--ref", "main"]);
    expect(result.code).toBe(2);
    expect(result.all).not.toContain("s3cret");
    expect(installed()).toBe(false);
  });

  it("RF-2.S1: a home folder that is a repository is not copied with the plugin", async () => {
    box.git(box.home, "init", "-q");
    fs.writeFileSync(path.join(box.home, ".netrc"), "machine x password s3cret");
    const source = writePlugin(path.join(box.home, "plugins", "demo"), { build: [["node", "-e", ""]] });
    expect((await box.run(["plugin", "install", source])).code).toBe(0);
    const dir = path.join(box.data, "plugins", box.registry().plugins.demo.dir as string);
    expect(fs.readdirSync(dir).sort()).toEqual(["devbooster-plugin.json", "main.mjs"]);
  });

  it("RF-6.H1: the SSH command configured in Git is the one used", async () => {
    const marker = path.join(box.base, "used");
    const ssh = path.join(box.base, "my-ssh");
    fs.writeFileSync(ssh, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(box.home, ".gitconfig"), `[core]\n\tsshCommand = ${ssh}\n`);
    await box.run(["plugin", "install", "ssh://git@example.test/r.git", "--ref", "main"]);
    expect(fs.existsSync(marker)).toBe(true);
  });

  it("RF-4.S1: Git looks for programs in absolute folders only", () => {
    const before = process.env.PATH;
    process.env.PATH = [".", "node_modules/.bin", "/usr/bin", ""].join(path.delimiter);
    const seen = pluginEnvironment().PATH;
    process.env.PATH = before;
    expect(seen).toBe("/usr/bin");
  });

  it("RF-5.S1: a build that changes the version the tag said is rejected", async () => {
    const mono = path.join(box.base, "mono");
    const change = "const fs=require('fs');const f='devbooster-plugin.json';const m=JSON.parse(fs.readFileSync(f));m.version='9.0.0';fs.writeFileSync(f,JSON.stringify(m))";
    writePlugin(mono, { build: [["node", "-e", change]] });
    box.git(mono, "init", "-q", "-b", "main");
    box.git(mono, "add", "-A");
    box.git(mono, "commit", "-qm", "one");
    box.git(mono, "tag", "demo-v1.0.0");
    expect((await box.run(["plugin", "install", `file://${mono}`])).code).toBe(2);
    expect(installed()).toBe(false);
  });

  it("RF-2.S1: a link to nothing that would lead outside through another link is rejected", async () => {
    const source = box.plugin("source");
    fs.symlinkSync(".", path.join(source, "d"));
    fs.symlinkSync("d/../not-there-yet", path.join(source, "l"));
    expect((await box.run(["plugin", "install", source])).code).toBe(2);
    expect(installed()).toBe(false);
  });
});
