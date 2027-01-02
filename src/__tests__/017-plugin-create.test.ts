// 017-plugin-create: `devbooster plugin create` writes a new plugin and nothing else.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";

import { createSandbox, type Sandbox } from "../test-support/016-plugin-harness.js";

const repo = process.cwd();

/**
 * `npm` without network: `install` copies the compiler this repository already has,
 * `run build` compiles. The real `npm` is left for the manual demonstration.
 */
const NPM = `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const [action] = process.argv.slice(2);
if (action === "install")
  for (const name of ["typescript", "@types/node", "undici-types"])
    fs.cpSync(path.join(${JSON.stringify(repo)}, "node_modules", name), path.join("node_modules", name), { recursive: true, dereference: true });
else execFileSync(process.execPath, ["node_modules/typescript/bin/tsc"], { stdio: "inherit" });
`;

let box: Sandbox;
beforeAll(() => {
  box = createSandbox();
  const bin = path.join(box.base, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "npm"), NPM, { mode: 0o755 });
  box.env.PATH = `${bin}${path.delimiter}${box.env.PATH}`;
});
afterAll(() => box.dispose());

let turn = 0;
/** An empty folder to create plugins in. */
const parent = (): string => {
  const dir = path.join(box.base, `case-${++turn}`);
  fs.mkdirSync(dir);
  return dir;
};
const create = (name: string, into: string, cwd?: string) =>
  box.run(["plugin", "create", name, "--path", into], { cwd });

const files = (dir: string): string[] =>
  (fs.readdirSync(dir, { recursive: true }) as string[]).sort();

/** Compiles a created plugin and runs its test, as `npm test` would. */
const ownTest = (dir: string): number | null => {
  const run = (args: string[]) =>
    spawnSync(process.execPath, args, { cwd: dir, env: box.env, encoding: "utf8" });
  spawnSync("npm", ["install"], { cwd: dir, env: box.env });
  const built = run(["node_modules/typescript/bin/tsc"]);
  expect(built.stdout).toBe("");
  return run(["--test", "dist/hello.test.js"]).status;
};

describe("017-plugin-create plugin create", () => {
  it("RF-1.H1 RF-2.H1 RF-3.H1 017-plugin-create creates the plugin and says what is next", async () => {
    const into = parent();
    const result = await create("mi-plugin-2", into);
    expect(result.stderr).toBe("");
    expect(result.code).toBe(0);
    const dir = path.join(into, "mi-plugin-2");
    expect(result.stdout).toContain(dir);
    expect(result.stdout).toContain(`devbooster plugin test`);
    expect(files(into).filter(file => file.includes("tmp"))).toEqual([]);
    const manifest = JSON.parse(
      fs.readFileSync(path.join(dir, "devbooster-plugin.json"), "utf8")
    );
    expect(manifest.name).toBe("mi-plugin-2");
    expect(fs.readFileSync(path.join(dir, "package.json"), "utf8")).not.toContain("__NAME__");
  });

  it("RF-1.E1 017-plugin-create creates the folders that are missing", async () => {
    const into = parent();
    expect((await create("demo", "a/b", into)).code).toBe(0);
    expect(fs.existsSync(path.join(into, "a", "b", "demo", "package.json"))).toBe(true);
  });

  it("RF-1.F1 017-plugin-create fails when --path is a file", async () => {
    const file = path.join(parent(), "file");
    fs.writeFileSync(file, "x");
    const result = await create("demo", file);
    expect(result.code).toBe(1);
    expect(fs.readFileSync(file, "utf8")).toBe("x");
  });

  it("RF-1.S1 RF-3.F1 017-plugin-create rejects a name that is not one", async () => {
    const into = parent();
    for (const name of ["../x", "Demo", "a/b"]) {
      const result = await create(name, path.join(into, "in"));
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("minúsculas");
    }
    expect(files(into)).toEqual([]);
  });

  it("RF-2.E1 RF-2.F1 017-plugin-create needs a name and a path", async () => {
    const into = parent();
    for (const args of [["demo"], ["demo", "--path", ""], ["--path", "x"]])
      expect((await box.run(["plugin", "create", ...args], { cwd: into })).code).toBe(2);
    expect(files(into)).toEqual([]);
  });

  it("RF-3.E1 RF-3.S1 017-plugin-create rejects the names of DevBooster", async () => {
    const into = parent();
    for (const name of ["verify-x", "help", "check"]) {
      const result = await create(name, into);
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("reservado");
    }
    expect(files(into)).toEqual([]);
  });

  it("RF-4.H1 017-plugin-create fills an empty folder", async () => {
    const into = parent();
    fs.mkdirSync(path.join(into, "demo"));
    expect((await create("demo", into)).code).toBe(0);
    expect(fs.existsSync(path.join(into, "demo", "src", "main.ts"))).toBe(true);
  });

  it("RF-4.E1 017-plugin-create leaves a folder with a hidden file as it was", async () => {
    const into = parent();
    fs.mkdirSync(path.join(into, "demo"));
    fs.writeFileSync(path.join(into, "demo", ".keep"), "");
    const result = await create("demo", into);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("demo");
    expect(files(into)).toEqual(["demo", path.join("demo", ".keep")]);
  });

  it("RF-4.F1 017-plugin-create leaves nothing when it cannot write", async () => {
    const into = parent();
    fs.chmodSync(into, 0o500);
    try {
      expect((await create("demo", into)).code).toBe(1);
      expect(files(into)).toEqual([]);
    } finally {
      fs.chmodSync(into, 0o700);
    }
  });

  it("RF-4.S1 017-plugin-create does not write through a link", async () => {
    const into = parent();
    const target = parent();
    fs.symlinkSync(target, path.join(into, "demo"));
    expect((await create("demo", into)).code).toBe(1);
    expect(files(target)).toEqual([]);
  });

  it("RF-6.H1 RF-6.E1 RF-6.S1 017-plugin-create only writes files", async () => {
    const into = parent();
    const mark = path.join(into, "mark");
    fs.writeFileSync(
      path.join(into, "package.json"),
      JSON.stringify({ scripts: { preinstall: `touch ${mark}` } })
    );
    const offline = await box.run(["plugin", "create", "demo", "--path", "."], {
      cwd: into,
      env: { PATH: "" },
    });
    expect(offline.code).toBe(0);
    expect(fs.existsSync(mark)).toBe(false);
    const made = files(path.join(into, "demo"));
    expect(made).toContain(".gitignore");
    expect(made.filter(file => /node_modules|^dist/.test(file))).toEqual([]);
    expect((await box.run(["plugin", "list"])).stdout).toContain("No hay plugins");
  });

  it("RF-5.H1 RF-5.E1 RF-5.S1 017-plugin-create the new plugin complies, installs and answers", async () => {
    const into = parent();
    expect((await create("saludo", into)).code).toBe(0);
    const dir = path.join(into, "saludo");
    const tested = await box.run(["plugin", "test", dir]);
    expect(tested.code).toBe(0);
    expect((await box.run(["plugin", "install", dir])).code).toBe(0);
    const answer = await box.run(["saludo", "hello", "a b", "$(touch pwned)"]);
    expect(answer.code).toBe(0);
    expect(answer.stdout).toBe("hello a b $(touch pwned)\n");
    expect(fs.existsSync(path.join(box.work, "pwned"))).toBe(false);
  }, 60_000);

  it("RF-5.F1 017-plugin-create the test of the new plugin fails when its command breaks", async () => {
    const into = parent();
    expect((await create("roto", into)).code).toBe(0);
    const dir = path.join(into, "roto");
    expect(ownTest(dir)).toBe(0);
    const command = path.join(dir, "src", "hello.ts");
    fs.writeFileSync(command, fs.readFileSync(command, "utf8").replace("`hello ", "`bye "));
    expect(ownTest(dir)).toBe(1);
  }, 60_000);
});
