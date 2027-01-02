// 017-plugin-create: findings of the independent review.
import fs from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";

import { createSandbox, type Sandbox } from "../test-support/016-plugin-harness.js";

let box: Sandbox;
beforeAll(() => {
  box = createSandbox();
});
afterAll(() => box.dispose());

let turn = 0;
const parent = (name = `review-${++turn}`): string => {
  const dir = path.join(box.base, name);
  fs.mkdirSync(dir);
  return dir;
};
const create = (name: string, into: string) =>
  box.run(["plugin", "create", name, "--path", into]);
const template = (file: string) =>
  JSON.parse(
    fs.readFileSync(path.join("lib", "plugin-template", file), "utf8")
  ) as Record<string, unknown>;

describe("017-plugin-create review", () => {
  it("RF-5.H1 017-plugin-create the template declares what its build and test need", () => {
    const pkg = template("package.json") as {
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(Object.keys(pkg.devDependencies).sort()).toEqual(["@types/node", "typescript"]);
    expect(pkg.scripts.build).toBe("tsc");
    expect(pkg.scripts.test).toBe("tsc && node --test dist/hello.test.js");
  });

  it("RF-5.E1 017-plugin-create the build ignores workspaces and keeps the compiler in production", () => {
    expect(template("devbooster-plugin.json").build).toEqual([
      ["npm", "install", "--workspaces=false", "--include=dev"],
      ["npm", "run", "build"],
    ]);
  });

  it("RF-4.F1 017-plugin-create leaves no temporary folder or parent when the last step fails", async () => {
    const into = parent();
    const result = await create("a".repeat(300), path.join(into, "new", "deep"));
    expect(result.code).toBe(1);
    expect(fs.readdirSync(into)).toEqual([]);
  });

  it("RF-1.H1 017-plugin-create quotes a path with spaces in the next steps", async () => {
    const into = parent("with spaces");
    const result = await create("demo", into);
    expect(result.stdout).toContain(`plugin test '${path.join(into, "demo")}'`);
    expect(fs.readdirSync(into)).toEqual(["demo"]);
  });

  it("RF-4.H1 017-plugin-create fills the empty folder itself", async () => {
    const into = parent();
    fs.mkdirSync(path.join(into, "demo"));
    const before = fs.statSync(path.join(into, "demo")).ino;
    expect((await create("demo", into)).code).toBe(0);
    expect(fs.statSync(path.join(into, "demo")).ino).toBe(before);
    expect(fs.readdirSync(into)).toEqual(["demo"]);
  });

  it("RF-4.F1 017-plugin-create rejects an empty folder it cannot write", async () => {
    const into = parent();
    const dir = path.join(into, "demo");
    fs.mkdirSync(dir, { mode: 0o500 });
    try {
      expect((await create("demo", into)).code).toBe(1);
      expect(fs.readdirSync(dir)).toEqual([]);
      expect(fs.readdirSync(into)).toEqual(["demo"]);
    } finally {
      fs.chmodSync(dir, 0o700);
    }
  });

  it("RF-9.S1 017-plugin-create ends in 1 for a link that leads out, also without a build", async () => {
    const outside = path.join(box.base, "outside.mjs");
    fs.writeFileSync(outside, "");
    const dir = box.plugin("linked", {});
    fs.rmSync(path.join(dir, "main.mjs"));
    fs.symlinkSync(outside, path.join(dir, "main.mjs"));
    const result = await box.run(["plugin", "test", dir]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("sale del plugin");
  });

  it("RF-10.F1 017-plugin-create ends in 128 plus the signal", async () => {
    const mark = path.join(box.base, "started");
    const dir = box.plugin("slow", {
      build: [["node", "build.mjs"]],
      files: {
        "build.mjs": `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(mark)}, ""); setInterval(() => {}, 1000);`,
      },
    });
    const { child, done } = box.start(["plugin", "test", dir]);
    for (let wait = 0; wait < 500 && !fs.existsSync(mark); wait++)
      await new Promise(resolve => setTimeout(resolve, 20));
    child.kill("SIGTERM");
    expect((await done).code).toBe(143);
  }, 20_000);
});
