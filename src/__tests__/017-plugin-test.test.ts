// 017-plugin-create: `devbooster plugin test` builds and checks a plugin without installing it.
import fs from "node:fs";
import path from "node:path";

import { afterAll, describe, expect, it } from "@jest/globals";

import { createSandbox, type Sandbox } from "../test-support/016-plugin-harness.js";

const sandboxes: Sandbox[] = [];
const sandbox = (...args: Parameters<typeof createSandbox>): Sandbox => {
  const created = createSandbox(...args);
  fs.mkdirSync(path.join(created.base, "tmp"));
  created.env.TMPDIR = path.join(created.base, "tmp");
  sandboxes.push(created);
  return created;
};
afterAll(() => sandboxes.forEach(each => each.dispose()));

const snapshot = (dir: string): string =>
  (fs.readdirSync(dir, { recursive: true }) as string[])
    .sort()
    .map(file => {
      const full = path.join(dir, file);
      return fs.lstatSync(full).isFile()
        ? `${file}=${fs.readFileSync(full, "utf8")}`
        : file;
    })
    .join("\n");

const leftovers = (box: Sandbox): string[] =>
  fs.readdirSync(path.join(box.base, "tmp"));

const build = [["node", "build.mjs"]];
const builds = (body: string): Record<string, string> => ({ "build.mjs": body });
const writesEntry = builds(
  `import fs from "node:fs"; fs.mkdirSync("out", { recursive: true }); fs.writeFileSync("out/main.mjs", "");`
);

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const until = async (ready: () => boolean): Promise<void> => {
  for (let turn = 0; turn < 500 && !ready(); turn++)
    await new Promise(resolve => setTimeout(resolve, 20));
  expect(ready()).toBe(true);
};

/** A build that starts a child, notes its pid and never ends. */
const hangs = (pidFile: string) =>
  builds(`import fs from "node:fs"; import { spawn } from "node:child_process";
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
fs.writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));
setInterval(() => {}, 1000);`);

describe("017-plugin-create plugin test", () => {
  it("RF-7.H1 RF-8.H1 RF-9.H1 RF-10.H1 017-plugin-create approves a valid plugin and leaves it as it was", async () => {
    const box = sandbox();
    const dir = box.plugin("demo", {
      build,
      entry: "out/main.mjs",
      files: writesEntry,
    });
    fs.rmSync(path.join(dir, "out"), { recursive: true });
    const before = snapshot(dir);
    const result = await box.run(["plugin", "test", dir]);
    expect(result.stderr).toBe("");
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/demo 1\.0\.0 cumple/);
    expect(snapshot(dir)).toBe(before);
    expect(fs.existsSync(box.data)).toBe(false);
    expect(leftovers(box)).toEqual([]);
  });

  it("RF-7.E1 017-plugin-create builds a plugin of a monorepo with what it shares", async () => {
    const box = sandbox();
    const repo = path.join(box.base, "mono");
    const dir = box.plugin("mono/plugins/demo", {
      build,
      entry: "out/main.mjs",
      files: builds(
        `import fs from "node:fs"; fs.mkdirSync("out"); fs.copyFileSync("../../shared/lib.mjs", "out/main.mjs");`
      ),
    });
    fs.rmSync(path.join(dir, "out"), { recursive: true, force: true });
    fs.mkdirSync(path.join(repo, "shared"));
    fs.writeFileSync(path.join(repo, "shared", "lib.mjs"), "");
    box.git(repo, "init", "-q");
    const result = await box.run(["plugin", "test", dir]);
    expect(result.code).toBe(0);
    expect(fs.existsSync(path.join(dir, "out"))).toBe(false);
  });

  it("RF-7.F1 017-plugin-create names the folder that is not there", async () => {
    const box = sandbox();
    const result = await box.run(["plugin", "test", "nowhere"]);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(path.join(box.work, "nowhere"));
  });

  it("RF-7.S1 017-plugin-create never runs a command of the plugin", async () => {
    const box = sandbox();
    const mark = path.join(box.base, "mark");
    const dir = box.plugin("demo", {
      script: `fs.writeFileSync(${JSON.stringify(mark)}, ""); reply("");`,
    });
    expect((await box.run(["plugin", "test", dir])).code).toBe(0);
    expect(fs.existsSync(mark)).toBe(false);
  });

  it("RF-8.E1 017-plugin-create says which protocols it admits", async () => {
    const box = sandbox();
    const result = await box.run(["plugin", "test", box.plugin("demo", { protocol: 9 })]);
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/protocolo 9.*admite: 1/);
  });

  it("RF-8.F1 017-plugin-create rejects a folder without manifest", async () => {
    const box = sandbox();
    const result = await box.run(["plugin", "test", box.work]);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("devbooster-plugin.json");
  });

  it("RF-8.S1 017-plugin-create does not build with an invalid manifest", async () => {
    const box = sandbox();
    const mark = path.join(box.base, "mark");
    const files = builds(`import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(mark)}, "");`);
    const invalid = box.plugin("invalid", { build, files, manifest: { extra: 1 } });
    const reserved = box.plugin("reserved", { build, files, name: "check" });
    expect((await box.run(["plugin", "test", invalid])).code).toBe(2);
    expect((await box.run(["plugin", "test", reserved])).code).toBe(2);
    expect(fs.existsSync(mark)).toBe(false);
  });

  it("RF-9.E1 017-plugin-create fails when the build leaves no entry", async () => {
    const box = sandbox();
    const dir = box.plugin("demo", { build, entry: "out/main.mjs", files: builds("") });
    fs.rmSync(path.join(dir, "out"), { recursive: true });
    const result = await box.run(["plugin", "test", dir]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("out/main.mjs");
    expect(leftovers(box)).toEqual([]);
  });

  it("RF-9.F1 017-plugin-create shows the output of a build that fails", async () => {
    const box = sandbox();
    const dir = box.plugin("demo", {
      build,
      files: builds(`console.error("boom"); process.exit(3);`),
    });
    const result = await box.run(["plugin", "test", dir]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("boom");
    expect(leftovers(box)).toEqual([]);
  });

  it("RF-9.S1 017-plugin-create rejects a built entry that leads out of the plugin", async () => {
    const box = sandbox();
    const outside = path.join(box.base, "outside.mjs");
    fs.writeFileSync(outside, "");
    const dir = box.plugin("demo", {
      build,
      entry: "out.mjs",
      files: builds(
        `import fs from "node:fs"; fs.rmSync("out.mjs", { force: true }); fs.symlinkSync(${JSON.stringify(outside)}, "out.mjs");`
      ),
    });
    expect((await box.run(["plugin", "test", dir])).code).toBe(1);
  });

  it("RF-10.E1 RF-10.S1 017-plugin-create stops a build over the limit and its children", async () => {
    const box = sandbox({ installSeconds: 2 });
    const pidFile = path.join(box.base, "pid");
    const dir = box.plugin("demo", { build, files: hangs(pidFile) });
    const result = await box.run(["plugin", "test", dir]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("límite");
    await until(() => !alive(Number(fs.readFileSync(pidFile, "utf8"))));
    expect(leftovers(box)).toEqual([]);
  }, 20_000);

  it("RF-10.F1 017-plugin-create ends in 130 when the user interrupts", async () => {
    const box = sandbox();
    const pidFile = path.join(box.base, "pid");
    const dir = box.plugin("demo", { build, files: hangs(pidFile) });
    const before = snapshot(dir);
    const { child, done } = box.start(["plugin", "test", dir]);
    await until(() => fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8") !== "");
    child.kill("SIGINT");
    expect((await done).code).toBe(130);
    await until(() => !alive(Number(fs.readFileSync(pidFile, "utf8"))));
    expect(snapshot(dir)).toBe(before);
    expect(fs.existsSync(box.data)).toBe(false);
    expect(leftovers(box)).toEqual([]);
  }, 20_000);
});
