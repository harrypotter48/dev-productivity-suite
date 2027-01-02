// 019-plugin-list-remote: what a Git repository offers, through the real CLI and without network.
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, writePlugin, type PluginOptions, type Sandbox, type Result } from "../test-support/016-plugin-harness";

jest.setTimeout(60_000);

const until = async (ready: () => boolean): Promise<void> => {
  for (let tries = 0; tries < 600 && !ready(); tries++) await new Promise(resolve => setTimeout(resolve, 25));
  expect(ready()).toBe(true);
};

interface Listed {
  repositories: { url: string; plugins: Record<string, string | null>[] }[];
  failed: { url: string; reason: string }[];
}

const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;

describe("019-plugin-list-remote", () => {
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
    mono = repository("mono");
    url = `file://${mono}`;
  });

  function repository(name: string): string {
    const folder = path.join(box.base, name);
    fs.mkdirSync(folder);
    box.git(folder, "init", "-q", "-b", "main");
    return folder;
  }
  const commit = (folder = mono, ...tags: string[]): void => {
    box.git(folder, "add", "-A");
    box.git(folder, "commit", "-q", "--allow-empty", "-m", "work");
    for (const tag of tags) box.git(folder, "tag", "-f", tag);
  };
  const plugin = (subfolder: string, options: PluginOptions = {}, folder = mono): void =>
    void writePlugin(path.join(folder, subfolder), options);
  const file = (relative: string, content: string): void => {
    fs.mkdirSync(path.dirname(path.join(mono, relative)), { recursive: true });
    fs.writeFileSync(path.join(mono, relative), content);
  };
  const remote = (...args: string[]): Promise<Result> => box.run(["plugin", "list-remote", ...args]);
  const json = (result: Result): Listed => JSON.parse(result.stdout) as Listed;
  const plugins = async (): Promise<Record<string, string | null>[]> =>
    json(await remote(url, "--json")).repositories[0].plugins;
  const install = (from: string, subfolder: string, name = "demo", version = "1.0.0") =>
    box.run(["plugin", "install", from, "--path", subfolder, "--ref", `${name}-v${version}`]);
  const registryFile = (): string => path.join(box.data, "registry.json");

  /** Two plugins of two repositories, installed. */
  const twoRepositories = async (): Promise<string> => {
    plugin("plugins/demo");
    commit(mono, "demo-v1.0.0");
    const other = repository("other");
    plugin("plugins/two", { name: "two" }, other);
    commit(other, "two-v1.0.0");
    expect((await install(url, "plugins/demo")).code).toBe(0);
    expect((await install(`file://${other}`, "plugins/two", "two")).code).toBe(0);
    return other;
  };

  it("RF-1.H1: name, highest tagged version, installed version and subfolder", async () => {
    plugin("plugins/demo");
    commit(mono, "demo-v1.0.0");
    expect((await install(url, "plugins/demo")).code).toBe(0);
    plugin("plugins/demo", { version: "1.1.0" });
    commit(mono, "demo-v1.1.0");
    const result = await remote(url);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(url);
    expect(result.stdout).toMatch(/demo +1\.1\.0 +instalado 1\.0\.0 +plugins\/demo/);
  });

  it("RF-1.E1: installed from another repository is not installed from this one", async () => {
    const other = repository("other");
    plugin("plugins/demo", {}, other);
    commit(other, "demo-v1.0.0");
    await install(`file://${other}`, "plugins/demo");
    plugin("plugins/demo");
    commit(mono, "demo-v1.0.0");
    expect((await remote(url)).stdout).toMatch(/demo +1\.0\.0 +no instalado +plugins\/demo/);
  });

  it("RF-1.F1: a repository without plugins says so and ends with 0, also when it is empty", async () => {
    const empty = await remote(url);
    expect(empty).toMatchObject({ code: 0 });
    expect(empty.stdout).toMatch(/No hay plugins/);
    file("README.md", "x");
    commit();
    expect((await remote(url)).stdout).toMatch(/No hay plugins/);
  });

  it("RF-1.S1: an option or a transport that is not admitted never reaches Git", async () => {
    const marker = path.join(box.base, "ran");
    for (const args of [["--", `--upload-pack=touch ${marker}`], ["git://127.0.0.1/x"], [mono]]) {
      const result = await remote(...args);
      expect(result.code).toBe(2);
    }
    expect(fs.existsSync(marker)).toBe(false);
    expect(fs.existsSync(box.data)).toBe(false);
  });

  it("RF-2.H1: plugins in any folder appear", async () => {
    plugin("plugins/a", { name: "a" });
    plugin("tools/b", { name: "b" });
    commit(mono, "a-v1.0.0", "b-v2.0.0");
    expect(await plugins()).toMatchObject([
      { name: "a", folder: "plugins/a", version: "1.0.0", installed: null },
      { name: "b", folder: "tools/b", version: "2.0.0" },
    ]);
  });

  it("RF-2.E1: the root counts and node_modules does not", async () => {
    plugin(".");
    plugin("node_modules/dep", { name: "dep" });
    plugin("x/node_modules/dep", { name: "dep" });
    box.git(mono, "add", "-f", "-A");
    commit(mono, "demo-v1.0.0");
    expect(await plugins()).toMatchObject([{ name: "demo", folder: "." }]);
  });

  it("RF-2.F1: a folder with the name of the manifest is not a plugin", async () => {
    file("plugins/x/devbooster-plugin.json/a.txt", "x");
    commit();
    expect(await plugins()).toEqual([]);
  });

  it("RF-2.S1: a manifest that is a link is not read through", async () => {
    const outside = path.join(box.base, "outside.json");
    writePlugin(path.join(box.base, "elsewhere"), { name: "leaked" });
    fs.copyFileSync(path.join(box.base, "elsewhere", "devbooster-plugin.json"), outside);
    fs.mkdirSync(path.join(mono, "plugins", "x"), { recursive: true });
    fs.symlinkSync(outside, path.join(mono, "plugins", "x", "devbooster-plugin.json"));
    commit();
    const result = await remote(url);
    expect(result.code).toBe(0);
    expect(result.stdout).not.toContain("leaked");
    expect(result.stdout).toMatch(/plugins\/x.*enlace/);
  });

  it("RF-3.H1: a plugin without tags appears marked", async () => {
    plugin("plugins/demo");
    commit();
    expect((await remote(url)).stdout).toMatch(/demo +sin etiqueta +no instalado +plugins\/demo/);
  });

  it("RF-3.E1: tags of other plugins do not count", async () => {
    plugin("plugins/demo");
    commit(mono, "other-v1.0.0", "demo-extra-v2.0.0");
    expect(await plugins()).toMatchObject([{ version: null }]);
  });

  it("RF-3.F1: a tag that is not a version does not count", async () => {
    plugin("plugins/demo");
    commit(mono, "demo-vlatest", "demo-v1.0");
    expect(await plugins()).toMatchObject([{ version: null }]);
  });

  it("RF-4.H1: a broken manifest is listed with its reason and the others go on", async () => {
    plugin("plugins/demo");
    plugin("plugins/old", { name: "old", protocol: 9 });
    commit(mono, "demo-v1.0.0");
    const result = await remote(url);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/demo +1\.0\.0/);
    expect(result.stdout).toMatch(/plugins\/old.*protocolo 9/);
  });

  it("RF-4.E1: with every manifest broken every folder is listed", async () => {
    file("a/devbooster-plugin.json", "{}");
    file("b/devbooster-plugin.json", "[]");
    commit();
    const result = await remote(url, "--json");
    expect(result.code).toBe(0);
    expect(json(result).repositories[0].plugins.map(each => each.folder)).toEqual(["a", "b"]);
    for (const each of json(result).repositories[0].plugins) expect(each.error).toBeTruthy();
  });

  it("RF-4.F1: a manifest that is not JSON does not stop the listing", async () => {
    file("a/devbooster-plugin.json", "{ nope:");
    plugin("b/demo");
    commit(mono, "demo-v1.0.0");
    expect(await plugins()).toMatchObject([{ folder: "a", error: expect.any(String) }, { name: "demo" }]);
  });

  it("RF-4.S1: a name that leaves its place is not valid", async () => {
    plugin("a", { name: "../x" });
    commit();
    expect(await plugins()).toMatchObject([{ folder: "a", name: null, error: expect.any(String) }]);
  });

  it("RF-5.H1: without URL every repository of the installed plugins is listed", async () => {
    const other = await twoRepositories();
    const result = await remote();
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(url);
    expect(result.stdout).toContain(`file://${other}`);
    expect(result.stdout).toMatch(/two +1\.0\.0 +instalado 1\.0\.0/);
  });

  it("RF-5.E1: a repository with two plugins, one disabled, is listed once", async () => {
    plugin("plugins/demo");
    plugin("plugins/two", { name: "two" });
    commit(mono, "demo-v1.0.0", "two-v1.0.0");
    await install(url, "plugins/demo");
    await install(url, "plugins/two", "two");
    await box.run(["plugin", "disable", "demo"]);
    await box.run(["plugin", "disable", "two"]);
    const listed = json(await remote("--json"));
    expect(listed.repositories).toHaveLength(1);
    expect(listed.repositories[0].plugins).toHaveLength(2);
  });

  it("RF-5.F1: an unreadable registry ends with 2 and is not rewritten", async () => {
    fs.mkdirSync(box.data, { recursive: true });
    fs.writeFileSync(registryFile(), "{");
    expect((await remote()).code).toBe(2);
    expect((await remote(url)).code).toBe(2);
    expect(fs.readFileSync(registryFile(), "utf8")).toBe("{");
  });

  it("RF-6.H1: with nothing installed the URL is asked for", async () => {
    const result = await remote();
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/URL/);
  });

  it("RF-6.E1: plugins of a folder or linked give no repository", async () => {
    await box.run(["plugin", "install", box.plugin("source")]);
    await box.run(["plugin", "install", box.plugin("linked", { name: "linked" }), "--link"]);
    expect((await remote()).code).toBe(2);
  });

  it("RF-6.F1: with --json the error goes to the error output", async () => {
    const result = await remote("--json");
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/URL/);
  });

  it("RF-7.H1: a repository that is gone is named and the other is listed", async () => {
    const other = await twoRepositories();
    fs.rmSync(other, { recursive: true });
    const result = await remote();
    expect(result.code).toBe(1);
    expect(result.stdout).toMatch(/demo +1\.0\.0/);
    expect(result.stderr).toContain(`file://${other}`);
  });

  it("RF-7.E1: the only repository asked for does not exist", async () => {
    const result = await remote(`file://${mono}-nope`);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`file://${mono}-nope`);
  });

  it("RF-9.H1: --json writes only a document with the same data", async () => {
    plugin("plugins/demo");
    commit(mono, "demo-v1.0.0");
    await install(url, "plugins/demo");
    const result = await remote(url, "--json");
    expect(result).toMatchObject({ code: 0, stderr: "" });
    expect(json(result)).toEqual({
      repositories: [{ url, plugins: [{ name: "demo", folder: "plugins/demo", version: "1.0.0", installed: "1.0.0" }] }],
      failed: [],
    });
  });

  it("RF-9.E1: a repository without plugins gives an empty list", async () => {
    expect(json(await remote(url, "--json"))).toEqual({ repositories: [{ url, plugins: [] }], failed: [] });
  });

  it("RF-9.F1: a failure is in the document and the code is 1", async () => {
    const result = await remote(`file://${mono}-nope`, "--json");
    expect(result.code).toBe(1);
    expect(json(result)).toMatchObject({ repositories: [], failed: [{ url: `file://${mono}-nope`, reason: expect.any(String) }] });
  });

  it("RF-9.S1: control characters of the repository do not reach the document", async () => {
    plugin("plugins/\u001b[31m\u009bx");
    commit();
    const listed = json(await remote(url, "--json"));
    expect(listed.repositories[0].plugins[0].folder).not.toMatch(CONTROL);
  });

  it("RF-10.H1: a URL with a token is rejected and not shown", async () => {
    const result = await remote("https://user:s3cret@127.0.0.1/repo");
    expect(result.code).toBe(2);
    expect(result.all).not.toContain("s3cret");
  });

  it("RF-10.E1: an SSH URL with a user is admitted", async () => {
    const result = await box.run(["plugin", "list-remote", "ssh://git@127.0.0.1/me/mono.git"], {
      env: { GIT_SSH_COMMAND: "false" },
    });
    expect(result.code).toBe(1);
  });

  it("RF-10.F1: with --json the token is in no output either", async () => {
    const result = await remote("https://ghp_s3cret@127.0.0.1/repo", "--json");
    expect(result.code).toBe(2);
    expect(result.all).not.toContain("s3cret");
  });

  it("RF-10.S1: a transport that runs commands is rejected", async () => {
    const marker = path.join(box.base, "ran");
    expect((await remote(`ext::sh -c touch% ${marker}`)).code).toBe(2);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("RF-11.H1: escape sequences of a folder do not reach the terminal", async () => {
    plugin("plugins/\u001b[31mx");
    commit();
    const result = await remote(url);
    expect(result.code).toBe(0);
    expect(result.stdout).not.toMatch(CONTROL);
  });

  it("RF-11.E1: the reason of a broken manifest takes one line", async () => {
    file("a/devbooster-plugin.json", "{\n\n  \"name\": [\n");
    commit();
    const result = await remote(url);
    expect(result.stdout.trimEnd().split("\n")).toHaveLength(2);
  });

  it("RF-11.F1: a message of Git is shown in one line", async () => {
    const result = await remote(`file://${mono}-nope`);
    expect(result.stderr.trimEnd().split("\n")).toHaveLength(1);
    expect(result.stderr).not.toMatch(CONTROL);
  });

  it("INV-1 INV-2: nothing of the repository runs, and nothing is left or changed", async () => {
    const marker = path.join(box.base, "ran");
    const temporary = path.join(box.base, "tmp");
    fs.mkdirSync(temporary);
    plugin("plugins/demo", { build: [["node", "-e", `require('fs').writeFileSync(${JSON.stringify(marker)},'')`]] });
    commit(mono, "demo-v1.0.0");
    plugin("plugins/other", { name: "other" });
    commit(mono, "other-v1.0.0");
    await install(url, "plugins/other", "other");
    const before = fs.readFileSync(registryFile(), "utf8");
    const result = await box.run(["plugin", "list-remote", url], { env: { TMPDIR: temporary } });
    expect(result.code).toBe(0);
    expect(fs.existsSync(marker)).toBe(false);
    expect(fs.readdirSync(temporary)).toEqual([]);
    expect(fs.readFileSync(registryFile(), "utf8")).toBe(before);
  });

  it("INV-3: plugin list keeps its output", async () => {
    expect((await box.run(["plugin", "list"])).stdout).toBe("No hay plugins instalados.\n");
  });

  describe("over HTTP", () => {
    let server: http.Server;
    let base: string;
    let sockets: Set<net.Socket>;
    let requests: string[];
    let unauthorized: boolean;

    beforeEach(async () => {
      sockets = new Set();
      requests = [];
      unauthorized = false;
      // It never answers, unless it asks for a password.
      server = http.createServer((request, response) => {
        requests.push(request.url!);
        if (unauthorized) response.writeHead(401, { "WWW-Authenticate": 'Basic realm="x"' }).end();
      });
      server.on("connection", socket => {
        sockets.add(socket);
        socket.on("close", () => sockets.delete(socket));
      });
      await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
      base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;
    });
    afterEach(async () => {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    });

    it("RF-7.F1: a download over the time limit is stopped and counts as a failure", async () => {
      const result = await remote(`${base}/repo`, "--json");
      expect(result.code).toBe(1);
      expect(json(result).failed[0].reason).toMatch(/límite/);
    });

    it("RF-7.S1: a repository that asks for a password fails without asking", async () => {
      unauthorized = true;
      fs.writeFileSync(path.join(box.home, ".gitconfig"), "[credential]\n\thelper =\n");
      const result = await remote(`${base}/repo`);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(`${base}/repo`);
    });

    it("RF-8.H1 RF-8.F1: an interruption ends with 128 plus the signal and stops Git and its children", async () => {
      const { child, done } = box.start(["plugin", "list-remote", `${base}/repo`]);
      await until(() => requests.length > 0);
      child.kill("SIGINT");
      expect((await done).code).toBe(130);
      await until(() => sockets.size === 0);
    });

    it("RF-8.E1: after an interruption the next repository is not asked", async () => {
      await twoRepositories();
      const registry = box.registry();
      registry.plugins.demo.origin = `${base}/a`;
      registry.plugins.two.origin = `${base}/b`;
      fs.writeFileSync(registryFile(), JSON.stringify(registry));
      const { child, done } = box.start(["plugin", "list-remote"]);
      await until(() => requests.length > 0);
      child.kill("SIGINT");
      expect((await done).code).toBe(130);
      expect(requests.filter(each => each.startsWith("/b"))).toEqual([]);
    });
  });
});
