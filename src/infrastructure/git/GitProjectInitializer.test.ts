// 013-plantillas-minimas: Git of a new project, with real Git in temporary folders and an isolated HOME.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { GitProjectInitializer } from "./GitProjectInitializer";

describe("013-plantillas-minimas git", () => {
  let base: string;
  let env: NodeJS.ProcessEnv;
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, env, stdio: "pipe" }).toString().trim();
  const project = (name: string) => {
    const dir = path.join(base, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "a.txt"), "a");
    return dir;
  };

  beforeEach(() => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-013-git-")));
    fs.writeFileSync(path.join(base, "gitconfig"), "[user]\n\tname = t\n\temail = t@example.test\n");
    env = {
      PATH: process.env.PATH,
      HOME: base,
      GIT_CONFIG_GLOBAL: path.join(base, "gitconfig"),
      GIT_CONFIG_NOSYSTEM: "1",
    };
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  it("RF-10.H1, RF-10.S1, RF-22.H1: one commit with the literal message", async () => {
    const dir = project("p");
    await new GitProjectInitializer(env).init(dir, 'a; touch hacked "b"');
    expect(git(dir, "log", "--format=%s")).toBe('a; touch hacked "b"');
    expect(fs.existsSync(path.join(dir, "hacked"))).toBe(false);
  });

  it("RF-21.H1, RF-21.S1: an outer repository is detected and left untouched", async () => {
    const outer = project("outer");
    git(outer, "init");
    git(outer, "add", "a.txt");
    const before = git(outer, "status", "--porcelain");
    const initializer = new GitProjectInitializer(env);
    const inner = project("outer/apps/tienda");
    expect(await initializer.isInsideRepository(inner)).toBe(true);
    expect(git(outer, "status", "--porcelain", "--untracked-files=no")).toBe(before.split("\n")[0]);
    expect(await initializer.isInsideRepository(project("alone"))).toBe(false);
  });

  it("RF-22.E1, RF-22.S1: GIT_DIR and GIT_WORK_TREE of another repository are ignored", async () => {
    const other = project("other");
    git(other, "init");
    const dir = project("p");
    await new GitProjectInitializer({
      ...env,
      GIT_DIR: path.join(other, ".git"),
      GIT_WORK_TREE: other,
    }).init(dir, "first");
    expect(git(dir, "log", "--format=%s")).toBe("first");
    expect(() => git(other, "log")).toThrow();
  });

  it("RF-17.H1, RF-17.S1: without identity it fails naming the cause and no environment", async () => {
    fs.writeFileSync(path.join(base, "gitconfig"), "[user]\n\tuseConfigOnly = true\n");
    const failure = new GitProjectInitializer({ ...env, SECRET: "s3cr3t-value" }).init(project("p"), "m");
    await expect(failure).rejects.toThrow(/email|identity|name/i);
    await failure.catch(error => expect(String(error)).not.toContain("s3cr3t-value"));
  });

  it("RF-17.E1: Git not installed is a failure", async () => {
    await expect(new GitProjectInitializer({ ...env, PATH: base }).init(project("p"), "m")).rejects.toThrow("Git no está instalado");
  });

  it("RF-17.F1: a hook that rejects the commit is a failure", async () => {
    const hooks = path.join(base, "hooks");
    fs.mkdirSync(hooks);
    fs.writeFileSync(path.join(hooks, "pre-commit"), "#!/bin/sh\necho rechazado >&2\nexit 1\n", { mode: 0o755 });
    fs.appendFileSync(path.join(base, "gitconfig"), `[core]\n\thooksPath = ${hooks}\n`);
    await expect(new GitProjectInitializer(env).init(project("p"), "m")).rejects.toThrow("rechazado");
  });
});
