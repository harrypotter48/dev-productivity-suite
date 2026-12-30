// 015-comprobadores-en-devbooster: a checked project decides which installed version checks it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { ConfinedFileReader } from "../infrastructure/fs/ConfinedFileReader";
import { GitRepositoryFiles } from "../infrastructure/git/GitRepositoryFiles";
import { isSupportsRequest } from "../infrastructure/cli/supports";
import type { PinnedContext } from "../infrastructure/version/run-pinned-version";

// The specifier is a variable so a missing function fails an assertion, not the whole file.
const verifyModule = async (): Promise<Record<string, unknown>> => {
  const specifier = "../infrastructure/cli/commands/verify/verify";
  return import(specifier) as Promise<Record<string, unknown>>;
};
type Command = (args: string[], context: PinnedContext) => Promise<number>;
type Available = (name: string, context: PinnedContext) => Promise<boolean>;

const CONFIG = ".devbooster/config.yaml";
const PATCH = "diff --git a/src/a.js b/src/a.js\n--- a/src/a.js\n+++ b/src/a.js\n@@ -0,0 +1,1 @@\n+if (ok) run();\n";

describe("015-comprobadores-en-devbooster pinned version", () => {
  let base: string;
  let home: string;
  let project: string;
  let commits: number;

  const write = (root: string, file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };

  beforeEach(() => {
    commits = 0;
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-015-p-")));
    home = path.join(base, "home");
    project = path.join(base, "project");
    fs.mkdirSync(home);
    fs.mkdirSync(project);
    execFileSync("git", ["init"], { cwd: project, stdio: "pipe" });
    write(project, "a.patch", PATCH);
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  /** An installed release as rigorkit leaves it: it says what it was asked, and answers `supports`. */
  const install = (version: string, { checks = true, code = 0 } = {}) => {
    const commit = String(++commits).padStart(40, "a");
    const release = path.join(home, ".dev-productivity-suite/releases", commit);
    write(release, "package.json", JSON.stringify({ name: "devbooster", version }));
    write(
      release,
      "dist/main.js",
      `const args = process.argv.slice(2);
if (args[0] === "supports") { if (${checks}) console.log("devbooster-supports-v1"); else process.exitCode = 1; }
else { process.stdout.write(JSON.stringify({ version: ${JSON.stringify(version)}, args, cwd: process.cwd() }) + "\\n"); process.exitCode = ${code}; }
`
    );
  };
  const pin = (version: string) => write(project, CONFIG, `schema: 1\nversion: ${version}\n`);

  const context = (cwd: string, extra: Partial<PinnedContext> = {}): PinnedContext => ({
    cwd,
    homeDir: home,
    version: "2.1.0",
    files: new GitRepositoryFiles(),
    reader: new ConfinedFileReader(),
    stderr: () => undefined,
    ...extra,
  });
  const verify = async (args: string[], cwd = project) => {
    const command = (await verifyModule()).runVerifyCommand as Command | undefined;
    expect(command).toBeDefined();
    const output = path.join(base, "output");
    const fd = fs.openSync(output, "w");
    let error = "";
    const code = await command!(args, context(cwd, { stdio: ["ignore", fd, fd], stderr: text => void (error += text) }));
    fs.closeSync(fd);
    const out = fs.readFileSync(output, "utf8");
    const ran = out.startsWith("{") ? (JSON.parse(out) as { version: string; args: string[]; cwd: string }) : undefined;
    return { code, out, error, ran };
  };
  const available = async (name: string, cwd = project) => {
    const answer = (await verifyModule()).supportsInProject as Available | undefined;
    expect(answer).toBeDefined();
    return answer!(name, context(cwd));
  };

  it("RF-11.H1: the pinned version checks, with the same arguments and exit code", async () => {
    install("2.2.0", { code: 1 });
    pin("2.2.0");
    const { code, ran } = await verify(["tests", "--base", "HEAD"]);
    expect(ran).toMatchObject({ version: "2.2.0", args: ["verify", "tests", "--base", "HEAD"] });
    expect(code).toBe(1);
  });

  it("RF-11.E1: without a pin the invoked version checks", async () => {
    install("2.2.0");
    const { code, out } = await verify(["trace", "--diff", "a.patch"]);
    expect(out).toContain("trace: FAIL");
    expect(code).toBe(1);
  });

  it("RF-11.E2: --root decides the version and paths stay relative to where it was called", async () => {
    install("2.2.0");
    pin("2.2.0");
    const caller = path.join(base, "caller");
    fs.mkdirSync(caller);
    const { ran } = await verify(["trace", "--root", "../project", "--base", "HEAD"], caller);
    expect(ran).toMatchObject({ version: "2.2.0", cwd: caller });
  });

  it("RF-11.F1: a pinned version that is not installed is named with its install command", async () => {
    pin("9.9.9");
    const { code, out, error } = await verify(["tests", "--base", "HEAD"]);
    expect(error).toContain("rigorkit update --devbooster-version 9.9.9");
    expect(out).toBe("");
    expect(code).toBe(2);
  });

  it("RF-11.F1: a pinned version without the check does not run it", async () => {
    install("2.0.0", { checks: false });
    pin("2.0.0");
    const { code, out, error } = await verify(["scenarios"]);
    expect(error).toContain("2.0.0");
    expect(out).toBe("");
    expect(code).toBe(2);
  });

  it.each([
    ["broken YAML", "version: [\n"],
    ["a link that leaves the project", undefined],
  ])("RF-11.F2: a configuration with %s does not approve", async (_name, content) => {
    if (content) write(project, CONFIG, content);
    else {
      write(base, "outside.yaml", "schema: 1\n");
      fs.mkdirSync(path.join(project, ".devbooster"));
      fs.symlinkSync(path.join(base, "outside.yaml"), path.join(project, CONFIG));
    }
    const { code, out, error } = await verify(["trace", "--diff", "a.patch"]);
    expect(error).toContain("config.yaml");
    expect(out).toBe("");
    expect(code).toBe(2);
  });

  it("RF-11.S1: a version that is a path runs nothing", async () => {
    write(project, "evil/dist/main.js", 'require("fs").writeFileSync("ran", "");\n');
    pin("./evil");
    const { code, out } = await verify(["trace", "--diff", "a.patch"]);
    expect(out).toBe("");
    expect(code).toBe(2);
    expect(fs.existsSync(path.join(project, "ran"))).toBe(false);
  });

  it("RF-11.H1: asking for help needs no pinned version", async () => {
    pin("9.9.9");
    const { code, out } = await verify(["tests", "--help"]);
    expect(out).toContain("Usage: devbooster verify tests");
    expect(code).toBe(0);
  });

  it.each(["verify-tests", "verify-trace", "verify-scenarios"])("RF-12.H1: %s is available without a pin and in a pinned version that has it", async name => {
    expect(isSupportsRequest(name, [])).toBe(true);
    expect(await available(name)).toBe(true);
    install("2.2.0");
    pin("2.2.0");
    expect(await available(name)).toBe(true);
  });

  it("RF-12.E1: not available when the pinned version lacks it", async () => {
    install("2.0.0", { checks: false });
    pin("2.0.0");
    expect(await available("verify-tests")).toBe(false);
  });

  it("RF-12.E2: not available when the pinned version is not installed, or the config is broken", async () => {
    pin("9.9.9");
    expect(await available("verify-tests")).toBe(false);
    write(project, CONFIG, "version: [\n");
    expect(await available("verify-tests")).toBe(false);
  });

  it("RF-12.F1: an unknown name is not available and the other answers stay", async () => {
    expect(await available("verify-nothing")).toBe(false);
    pin("9.9.9");
    expect(await available("check")).toBe(true);
    expect(await available("code-context")).toBe(true);
  });

  it("RF-11.E2: --root from a folder that holds the installed versions still finds them", async () => {
    install("2.2.0");
    pin("2.2.0");
    const { ran } = await verify(["trace", "--root", "project", "--base", "HEAD"], base);
    expect(ran).toMatchObject({ version: "2.2.0", cwd: base });
  });

  it.each<[string, () => void]>([
    [
      "a link to nothing",
      () => {
        fs.mkdirSync(path.join(project, ".devbooster"));
        fs.symlinkSync("missing.yaml", path.join(project, CONFIG));
      },
    ],
    ["a folder in its place", () => void fs.mkdirSync(path.join(project, CONFIG), { recursive: true })],
    ["its folder linked to nothing", () => fs.symlinkSync("missing", path.join(project, ".devbooster"))],
    ["a missing colon", () => write(project, CONFIG, "version 2.2.0\n")],
    ["a list instead of keys", () => write(project, CONFIG, "- version: 2.2.0\n")],
  ])("RF-11.F2: a configuration with %s does not approve", async (_name, arrange) => {
    arrange();
    const { code, out, error } = await verify(["trace", "--diff", "a.patch"]);
    expect(error).toContain("config.yaml");
    expect(out).toBe("");
    expect(code).toBe(2);
  });

  it.each(["", "# nothing yet\n", "schema: 1\n"])("RF-11.E1: a configuration that pins nothing (%j) is checked by the invoked version", async content => {
    write(project, CONFIG, content);
    const { out } = await verify(["trace", "--diff", "a.patch"]);
    expect(out).toContain("trace: FAIL");
  });

  it("RF-12.E1: the pinned version is asked about the check it would run", async () => {
    install("2.2.0");
    write(
      path.join(home, ".dev-productivity-suite/releases", "1".padStart(40, "a")),
      "dist/main.js",
      `const [first, name] = process.argv.slice(2);
if (first === "supports") { if (name === "verify-tests") console.log("devbooster-supports-v1"); else process.exitCode = 1; }
else process.stdout.write(JSON.stringify({ args: [first, name] }) + "\\n");
`
    );
    pin("2.2.0");
    expect(await available("verify-tests")).toBe(true);
    expect(await available("verify-trace")).toBe(false);
    expect((await verify(["tests", "--base", "HEAD"])).ran).toMatchObject({ args: ["verify", "tests"] });
    expect((await verify(["trace", "--base", "HEAD"])).code).toBe(2);
  });

  it("RF-11.H1: the pin applies from a subfolder even when Git refuses the repository", async () => {
    pin("9.9.9");
    const sub = path.join(project, "sub");
    fs.mkdirSync(sub);
    const command = (await verifyModule()).runVerifyCommand as Command;
    const files = new GitRepositoryFiles();
    files.root = () => Promise.reject(new Error("dubious ownership"));
    let error = "";
    const code = await command(["scenarios"], context(sub, { files, stdio: "ignore", stderr: text => void (error += text) }));
    expect(error).toContain("9.9.9");
    expect(code).toBe(2);
  });

  it("RF-11.F2: a --root that is not a folder is reported by the check, not as a broken configuration", async () => {
    const { code, out, error } = await verify(["trace", "--root", "a.patch", "--base", "HEAD"]);
    expect(error).toBe("");
    expect(out).toContain("trace: FAIL");
    expect(code).toBe(1);
  });

  it("RF-11.S1: when Git refuses the repository, a version kept inside the project still does not run", async () => {
    const inside = path.join(project, ".home");
    const release = path.join(inside, ".dev-productivity-suite/releases", "b".repeat(40));
    write(release, "package.json", JSON.stringify({ name: "devbooster", version: "2.2.0" }));
    write(release, "dist/main.js", 'require("fs").writeFileSync("ran", "");\n');
    pin("2.2.0");
    const sub = path.join(project, "sub");
    fs.mkdirSync(sub);
    const command = (await verifyModule()).runVerifyCommand as Command;
    const files = new GitRepositoryFiles();
    files.root = () => Promise.reject(new Error("dubious ownership"));
    let error = "";
    const code = await command(["scenarios"], context(sub, { homeDir: inside, files, stdio: "ignore", stderr: text => void (error += text) }));
    expect(fs.existsSync(path.join(sub, "ran"))).toBe(false);
    expect(error).toContain("2.2.0");
    expect(code).toBe(2);
  });
});
