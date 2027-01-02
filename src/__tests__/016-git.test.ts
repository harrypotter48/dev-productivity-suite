// 016-plugins-externos: install and update from a Git repository, without network.
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, writePlugin, type PluginOptions, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(60_000);

const until = async (ready: () => boolean): Promise<void> => {
  for (let tries = 0; tries < 400 && !ready(); tries++) await new Promise(resolve => setTimeout(resolve, 25));
  expect(ready()).toBe(true);
};

const says = (word: string): string => `reply(${JSON.stringify(word)});`;

describe("016-plugins-externos Git", () => {
  let box: Sandbox;
  let mono: string;
  let url: string;

  beforeAll(() => {
    box = createSandbox({ installSeconds: 5, gitTransports: "https:ssh:file:http" });
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    for (const name of fs.readdirSync(box.home)) fs.rmSync(path.join(box.home, name), { recursive: true, force: true });
    for (const name of fs.readdirSync(box.base))
      if (name !== "home" && name !== "work") fs.rmSync(path.join(box.base, name), { recursive: true, force: true });
    mono = path.join(box.base, "mono");
    url = `file://${mono}`;
    fs.mkdirSync(mono);
    box.git(mono, "init", "-q", "-b", "main");
  });

  const commit = (tag?: string): string => {
    box.git(mono, "add", "-A");
    box.git(mono, "commit", "-q", "--allow-empty", "-m", tag ?? "work");
    if (tag) box.git(mono, "tag", "-f", tag);
    return box.git(mono, "rev-parse", "HEAD");
  };
  /** Writes `plugins/demo`, commits it and tags it `demo-v<version>`. */
  const release = (version: string, options: PluginOptions = {}, tag = `demo-v${version}`): string => {
    writePlugin(path.join(mono, "plugins", "demo"), { version, script: says(`v${version}`), ...options });
    return commit(tag);
  };
  const install = (...extra: string[]) =>
    box.run(["plugin", "install", url, "--path", "plugins/demo", ...extra]);
  const update = () => box.run(["plugin", "update", "demo"]);
  const eco = async (): Promise<string> => (await box.run(["demo", "eco"])).stdout;
  const installed = (): string[] =>
    fs.existsSync(path.join(box.data, "registry.json")) ? Object.keys(box.registry().plugins) : [];
  const registryText = (): string => fs.readFileSync(path.join(box.data, "registry.json"), "utf8");

  it("RF-4.H1: the plugin of a subfolder is installed at the asked reference", async () => {
    const first = release("1.0.0");
    release("1.1.0");
    const result = await install("--ref", "demo-v1.0.0");
    expect(result.code).toBe(0);
    expect(box.registry().plugins.demo).toMatchObject({ kind: "git", origin: url, path: "plugins/demo", commit: first, version: "1.0.0" });
    expect(await eco()).toBe("v1.0.0");
    expect((await box.run(["plugin", "list"])).stdout).toContain(first);
  });

  it("RF-4.H1: a branch and a commit are references too", async () => {
    const first = release("1.0.0");
    box.git(mono, "branch", "stable");
    release("1.1.0");
    expect((await install("--ref", "stable")).code).toBe(0);
    expect(box.registry().plugins.demo.commit).toBe(first);
    expect((await install("--ref", first)).code).toBe(0);
    expect(await eco()).toBe("v1.0.0");
  });

  it("RF-4.E1: moving the tag does not change what is installed", async () => {
    const first = release("1.0.0");
    await install("--ref", "demo-v1.0.0");
    release("1.0.0", { script: says("moved") });
    expect(await eco()).toBe("v1.0.0");
    expect(box.registry().plugins.demo.commit).toBe(first);
  });

  it.each([
    [["--ref", "nope"], "plugins/demo"],
    [["--ref", "main"], "plugins/nope"],
  ])("RF-4.F1: %j in %s installs nothing", async (ref, subfolder) => {
    release("1.0.0");
    const result = await box.run(["plugin", "install", url, "--path", subfolder, ...ref]);
    expect(result.code).toBeGreaterThan(0);
    expect(installed()).toEqual([]);
  });

  it.each([["../x"], ["/etc"]])("RF-4.S1: the subfolder %s is rejected", async subfolder => {
    release("1.0.0");
    const result = await box.run(["plugin", "install", url, "--path", subfolder, "--ref", "main"]);
    expect(result.code).toBe(2);
    expect(installed()).toEqual([]);
  });

  it("RF-4.S1: a reference that looks like an option is rejected", async () => {
    release("1.0.0");
    const result = await install("--ref=--upload-pack=touch");
    expect(result.code).toBe(2);
    expect(installed()).toEqual([]);
  });

  it("RF-4.S1: a transport that runs commands is not used", async () => {
    const marker = path.join(box.base, "ran");
    const result = await box.run(["plugin", "install", `ext::sh -c touch% ${marker}`, "--ref", "main"]);
    expect(result.code).toBeGreaterThan(0);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-4.S1: no hook runs while downloading", async () => {
    release("1.0.0");
    const marker = path.join(box.base, "ran");
    const hooks = path.join(box.home, "template", "hooks");
    fs.mkdirSync(hooks, { recursive: true });
    fs.writeFileSync(path.join(hooks, "post-checkout"), `#!/bin/sh\ntouch '${marker}'\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(box.home, ".gitconfig"), `[init]\n\ttemplateDir = ${path.join(box.home, "template")}\n`);
    expect((await install()).code).toBe(0);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-4.S1: the repository of the current folder does not change what is downloaded", async () => {
    release("1.0.0");
    const other = path.join(box.base, "other");
    fs.cpSync(mono, other, { recursive: true });
    writePlugin(path.join(other, "plugins", "demo"), { script: says("impostor") });
    box.git(other, "commit", "-qam", "impostor");
    box.git(other, "tag", "-f", "demo-v1.0.0");
    box.git(box.work, "init", "-q");
    box.git(box.work, "config", `url.file://${other}.insteadOf`, url);
    const env = { GIT_DIR: path.join(box.work, ".git") };
    const result = await box.run(["plugin", "install", url, "--path", "plugins/demo"], { env });
    fs.rmSync(path.join(box.work, ".git"), { recursive: true });
    expect(result.code).toBe(0);
    expect(await eco()).toBe("v1.0.0");
  });

  it("RF-5.H1: without a reference the highest tagged version is installed", async () => {
    release("1.0.0");
    const second = release("1.2.0");
    release("1.3.0", {}, "unrelated");
    expect((await install()).code).toBe(0);
    expect(box.registry().plugins.demo).toMatchObject({ version: "1.2.0", commit: second, tag: "demo-v1.2.0" });
  });

  it("RF-5.E1: versions compare as numbers and other plugins' tags do not count", async () => {
    release("1.9.0");
    release("1.10.0");
    commit("other-v9.0.0");
    commit("demo-extra-v9.0.0");
    await install();
    expect(await eco()).toBe("v1.10.0");
  });

  it("RF-5.F1: without tags of the plugin a reference is asked for", async () => {
    release("1.0.0", {}, "other-v1.0.0");
    const result = await install();
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("--ref");
  });

  it("RF-5.S1: a tag that says another version than the manifest is rejected", async () => {
    release("1.0.0", {}, "demo-v2.0.0");
    const result = await install();
    expect(result.code).toBe(2);
    expect(installed()).toEqual([]);
  });

  describe("RF-6: over HTTP", () => {
    let server: http.Server;
    let port: number;
    let open: boolean;
    const basic = `Basic ${Buffer.from("owner:s3cret").toString("base64")}`;

    beforeEach(async () => {
      release("1.0.0");
      const bare = path.join(box.base, "bare.git");
      box.git(box.base, "clone", "-q", "--bare", mono, bare);
      box.git(bare, "update-server-info");
      open = false;
      server = http.createServer((request, response) => {
        if (!open && request.headers.authorization !== basic) {
          response.writeHead(401, { "WWW-Authenticate": 'Basic realm="x"' }).end();
          return;
        }
        const file = path.join(bare, decodeURIComponent(new URL(request.url!, "http://x").pathname));
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) response.writeHead(404).end();
        else response.end(fs.readFileSync(file));
      });
      await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
      port = (server.address() as net.AddressInfo).port;
      url = `http://127.0.0.1:${port}/`;
    });
    afterEach(async () => {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    });

    // The empty helper drops whatever the machine has configured, so its keychain is never touched.
    const configure = (helper?: string) =>
      fs.writeFileSync(
        path.join(box.home, ".gitconfig"),
        `[credential]\n\thelper =\n${helper ? `\thelper = "${helper}"\n` : ""}`
      );

    it("RF-6.H1: a private repository installs with the credential Git already has", async () => {
      configure("!f() { echo username=owner; echo password=s3cret; }; f");
      const result = await install();
      expect(result.code).toBe(0);
      expect(await eco()).toBe("v1.0.0");
      expect(registryText()).not.toContain("s3cret");
    });

    it("RF-6.E1: a public repository needs no credential", async () => {
      configure();
      open = true;
      expect((await install()).code).toBe(0);
    });

    it("RF-6.F1: a private repository without credential fails without asking", async () => {
      configure();
      const result = await install();
      expect(result.code).toBe(1);
      expect(installed()).toEqual([]);
    });

    it("RF-6.S1: a URL with a password or a token is rejected, not shown and not kept", async () => {
      for (const secret of [`owner:s3cret@`, `ghp_s3cret@`]) {
        url = `http://${secret}127.0.0.1:${port}/`;
        const result = await install("--ref", "main");
        expect(result.code).toBe(2);
        expect(result.all).not.toContain("s3cret");
        expect(installed()).toEqual([]);
      }
    });
  });

  it("RF-9.H1: a higher version replaces the installed one and both are said", async () => {
    release("1.0.0");
    await install();
    const second = release("1.2.0");
    const result = await update();
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/1\.0\.0.*1\.2\.0/);
    expect(await eco()).toBe("v1.2.0");
    expect(box.registry().plugins.demo.commit).toBe(second);
  });

  it.each(["1.0.0", "2.0.0"])("RF-9.E1: with %s installed and 1.0.0 the highest tag nothing changes", async version => {
    release("1.0.0");
    release(version, {}, version === "1.0.0" ? "demo-v1.0.0" : "next");
    await install("--ref", version === "1.0.0" ? "demo-v1.0.0" : "next");
    const before = registryText();
    const result = await update();
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(version);
    expect(registryText()).toBe(before);
  });

  it("RF-9.F1: a new version that does not build leaves the old one", async () => {
    release("1.0.0");
    await install();
    release("1.1.0", { build: [["node", "-e", "process.exit(1)"]] });
    expect((await update()).code).toBe(1);
    expect(await eco()).toBe("v1.0.0");
  });

  it("RF-9.E2: a command that is running ends well and the next one uses the new version", async () => {
    const started = path.join(box.base, "started");
    const go = path.join(box.base, "go");
    release("1.0.0", {
      files: { "word.txt": "old" },
      script: `fs.writeFileSync(${JSON.stringify(started)}, ""); while (!fs.existsSync(${JSON.stringify(go)})) await new Promise(done => setTimeout(done, 25)); reply(fs.readFileSync(new URL("./word.txt", import.meta.url), "utf8"));`,
    });
    await install();
    const running = box.start(["demo", "eco"]);
    await until(() => fs.existsSync(started));
    release("1.1.0");
    expect((await update()).code).toBe(0);
    fs.writeFileSync(go, "");
    expect(await running.done).toMatchObject({ stdout: "old", code: 0 });
    expect(await eco()).toBe("v1.1.0");
  });

  it("RF-9.E3: a plugin installed from a folder asks to be reinstalled", async () => {
    await box.run(["plugin", "install", box.plugin("source")]);
    const before = registryText();
    const result = await update();
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/install/);
    expect(registryText()).toBe(before);
  });

  it("RF-9.S1: the installed tag pointing to another commit is not installed", async () => {
    const first = release("1.0.0");
    await install();
    release("1.0.0", { script: says("rewritten") });
    const result = await update();
    expect(result.all).toMatch(/otro commit/);
    expect(box.registry().plugins.demo.commit).toBe(first);
    expect(await eco()).toBe("v1.0.0");
  });

  it("RF-9.F2: an unreachable origin ends with 1 and no tags with 2", async () => {
    release("1.0.0");
    await install();
    const before = registryText();
    box.git(mono, "tag", "-d", "demo-v1.0.0");
    expect((await update()).code).toBe(2);
    fs.rmSync(mono, { recursive: true });
    expect((await update()).code).toBe(1);
    expect(registryText()).toBe(before);
  });

  it("RF-19.E1: an interrupted update keeps the version and can be tried again", async () => {
    release("1.0.0");
    await install();
    const started = path.join(box.base, "started");
    const ready = path.join(box.base, "ready");
    release("1.1.0", {
      build: [["node", "-e", `const fs=require('fs');fs.writeFileSync(${JSON.stringify(started)},'');if(!fs.existsSync(${JSON.stringify(ready)}))setInterval(()=>{},1000)`]],
    });
    const { child, done } = box.start(["plugin", "update", "demo"]);
    await until(() => fs.existsSync(started));
    child.kill("SIGINT");
    expect((await done).code).toBe(130);
    expect(await eco()).toBe("v1.0.0");
    fs.writeFileSync(ready, "");
    expect((await update()).code).toBe(0);
    expect(await eco()).toBe("v1.1.0");
  });

  it("RF-19.F1: a download that never ends is stopped at the limit", async () => {
    const sockets: net.Socket[] = [];
    const server = net.createServer(socket => void sockets.push(socket));
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}/`;
    const result = await install("--ref", "main");
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => server.close(resolve));
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/límite.*5 s/);
    expect(installed()).toEqual([]);
    expect(fs.readdirSync(path.join(box.data, "plugins"))).toEqual([]);
  });
});
