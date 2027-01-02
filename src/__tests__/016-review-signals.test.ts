// 016-plugins-externos: findings of the security review of execution and management.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos signal and pipe findings", () => {
  let box: Sandbox;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => fs.rmSync(box.data, { recursive: true, force: true }));

  const until = async (ready: () => boolean): Promise<void> => {
    for (let tries = 0; tries < 400 && !ready(); tries++) await new Promise(resolve => setTimeout(resolve, 25));
    expect(ready()).toBe(true);
  };

  it("RF-19.S1: Ctrl+\\ stops the build too and ends with 131", async () => {
    const file = path.join(box.base, "pid");
    const source = box.plugin("source", {
      build: [["node", "-e", `require('fs').writeFileSync(${JSON.stringify(file)},String(process.pid));setTimeout(()=>{},15000)`]],
    });
    const { child, done } = box.start(["plugin", "install", source]);
    await until(() => fs.existsSync(file) && fs.readFileSync(file, "utf8") !== "");
    child.kill("SIGQUIT");
    const result = await done;
    const pid = Number(fs.readFileSync(file, "utf8"));
    let alive = true;
    try {
      process.kill(pid, 0);
      process.kill(pid, "SIGKILL");
    } catch {
      alive = false;
    }
    expect([result.code, alive]).toEqual([131, false]);
  });

  it("RF-19.H1: a reader that goes away during the build does not kill the install", async () => {
    const source = box.plugin("pipe", {
      build: [["node", "-e", "let n=0;const t=setInterval(()=>{console.log('line');if(++n>20)clearInterval(t)},20)"]],
    });
    const { child, done } = box.start(["plugin", "install", source]);
    child.stderr!.once("data", () => {
      child.stderr!.destroy();
      child.stdout!.destroy();
    });
    expect((await done).code).toBe(0);
    expect(box.registry().plugins.demo.version).toBe("1.0.0");
  });
});
