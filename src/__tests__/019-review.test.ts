// 019-plugin-list-remote: what the independent review found (RF-1, RF-2, RF-4, RF-10).
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, writePlugin, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(60_000);

describe("019-plugin-list-remote review", () => {
  let box: Sandbox;
  let mono: string;
  let url: string;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    mono = path.join(box.base, "mono");
    fs.rmSync(mono, { recursive: true, force: true });
    fs.mkdirSync(mono);
    url = `file://${mono}`;
    box.git(mono, "init", "-q", "-b", "main");
  });

  const commit = (...tags: string[]): void => {
    box.git(mono, "add", "-A");
    box.git(mono, "commit", "-q", "--allow-empty", "-m", "work");
    for (const tag of tags) box.git(mono, "tag", "-f", tag);
  };

  it("RF-1.H1: a sibling of an installed plugin is not installed", async () => {
    writePlugin(path.join(mono, "plugins", "demo"));
    writePlugin(path.join(mono, "plugins", "two"), { name: "two" });
    commit("demo-v1.0.0", "two-v1.0.0");
    await box.run(["plugin", "install", url, "--path", "plugins/demo"]);
    const result = await box.run(["plugin", "list-remote", url]);
    expect(result.stdout).toMatch(/demo +1\.0\.0 +instalado 1\.0\.0/);
    expect(result.stdout).toMatch(/two +1\.0\.0 +no instalado/);
  });

  it("RF-4.F1: a manifest too big to be one is listed with its reason", async () => {
    writePlugin(path.join(mono, "a"), { manifest: { padding: "x".repeat(300_000) } });
    commit();
    const result = await box.run(["plugin", "list-remote", url]);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/\ba\b.*no es un manifiesto/);
  });

  it("RF-2.H1: a main branch that does not exist is a failure, not an empty repository", async () => {
    writePlugin(path.join(mono, "a"));
    commit();
    box.git(mono, "symbolic-ref", "HEAD", "refs/heads/gone");
    const result = await box.run(["plugin", "list-remote", url]);
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/rama principal/);
  });

  it.each([
    "https:/user:s3cret@127.0.0.1/repo",
    "https://127.0.0.1/repo?private_token=s3cret",
  ])("RF-10.H1: %s is rejected without showing the token", async address => {
    const result = await box.run(["plugin", "list-remote", address]);
    expect(result.code).toBe(2);
    expect(result.all).not.toContain("s3cret");
  });
});
