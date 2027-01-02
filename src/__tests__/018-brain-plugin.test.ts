// 018-brain-plugin: `brain` is a plugin name like any other.
import fs from "node:fs";
import path from "node:path";

import { afterAll, describe, expect, it } from "@jest/globals";

import { createSandbox, type Sandbox } from "../test-support/016-plugin-harness.js";

const sandboxes: Sandbox[] = [];
const sandbox = (): Sandbox => {
  const created = createSandbox();
  sandboxes.push(created);
  return created;
};
afterAll(() => sandboxes.forEach(each => each.dispose()));

describe("018-brain-plugin", () => {
  it("RF-1.E1 RF-1.F1 RF-2.F1 018-brain-plugin without the plugin, brain is not known", async () => {
    const box = sandbox();
    expect((await box.run(["--help"])).stdout).not.toContain("brain");
    const result = await box.run(["brain", "find", "x"]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("unknown command");
    const supports = await box.run(["supports", "brain"]);
    expect([supports.code, supports.all]).toEqual([1, ""]);
  });

  it("RF-1.S1 018-brain-plugin runs nothing of a repository that carries one", async () => {
    const box = sandbox();
    const mark = path.join(box.base, "mark");
    box.plugin("work/plugins/brain", {
      name: "brain",
      script: `fs.writeFileSync(${JSON.stringify(mark)}, ""); reply("");`,
    });
    expect((await box.run(["brain", "find", "x"])).code).toBe(1);
    expect(fs.existsSync(mark)).toBe(false);
  });

  it("RF-1.H1 RF-2.H1 RF-2.E1 RF-2.S1 018-brain-plugin installs, answers supports and can be disabled", async () => {
    const box = sandbox();
    const mark = path.join(box.base, "mark");
    const dir = box.plugin("brain", {
      name: "brain",
      commands: [{ name: "find", description: "Buscar" }],
      script: `fs.writeFileSync(${JSON.stringify(mark)}, ""); reply("ran\\n");`,
    });
    expect((await box.run(["plugin", "install", dir])).code).toBe(0);
    expect((await box.run(["supports", "brain"])).stdout).toBe("devbooster-supports-v1\n");
    expect(fs.existsSync(mark)).toBe(false);
    expect((await box.run(["brain", "find", "x"])).stdout).toBe("ran\n");
    await box.run(["plugin", "disable", "brain"]);
    const supports = await box.run(["supports", "brain"]);
    expect([supports.code, supports.all]).toEqual([1, ""]);
  });
});
