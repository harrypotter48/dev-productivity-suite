// 016-plugins-externos: findings of the architecture review.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, writePlugin, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos architecture findings", () => {
  let box: Sandbox;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());

  const env = { HOME: "not-absolute" };

  it("RF-12.F2: with a HOME that cannot hold plugins an unknown command answers as the core", async () => {
    const run = await box.run(["nothing-here"], { env });
    expect(run.code).toBe(1);
    expect(run.stderr).toContain("unknown command");
  });

  it("RF-17.E1: there `supports` of an unknown name stays silent, and the help still shows", async () => {
    expect(await box.run(["supports", "demo"], { env })).toMatchObject({ code: 1, stdout: "", stderr: "" });
    const help = await box.run(["--help"], { env });
    expect(help.code).toBe(0);
    expect(help.stderr).toBe("");
  });

  it("RF-1.F1: a manifest of the main branch beyond the size limit is not read", async () => {
    const mono = path.join(box.base, "mono");
    writePlugin(mono, { manifest: { padding: "x".repeat(300 * 1024) } });
    box.git(mono, "init", "-q", "-b", "main");
    box.git(mono, "add", "-A");
    box.git(mono, "commit", "-qm", "one");
    box.git(mono, "tag", "demo-v1.0.0");
    const result = await box.run(["plugin", "install", `file://${mono}`]);
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/no es un manifiesto/);
    fs.rmSync(mono, { recursive: true });
  });
});
