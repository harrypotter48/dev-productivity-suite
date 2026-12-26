// 014-convenciones-frontend: a new project pins its version, and each project runs the one it pins.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createProject, readProjectConfig, type ProjectCreationPorts } from "../application/mutations/create-project";
import { createVirtualPorts } from "../infrastructure/check/virtualPorts";
import { ConfigResolver } from "../infrastructure/config/ConfigResolver";
import { ConfinedFileReader } from "../infrastructure/fs/ConfinedFileReader";
import { FileSystemProjectGenerator } from "../infrastructure/fs/FileSystemProjectGenerator";
import { GitProjectInitializer } from "../infrastructure/git/GitProjectInitializer";
import { GitRepositoryFiles } from "../infrastructure/git/GitRepositoryFiles";
import { FileSystemAddonRepository } from "../infrastructure/templates/FileSystemAddonRepository";
import { FileSystemTemplateRepository } from "../infrastructure/templates/FileSystemTemplateRepository";
import { runPinnedVersion } from "../infrastructure/version/run-pinned-version";

const repo = path.resolve(process.cwd());
const CURRENT = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8")).version as string;
const CONFIG = ".devbooster/config.yaml";
const ports: ProjectCreationPorts = {
  templates: new FileSystemTemplateRepository(path.join(repo, "templates")),
  addons: new FileSystemAddonRepository(path.join(repo, "addons")),
  generator: new FileSystemProjectGenerator(),
  git: new GitProjectInitializer(),
  schemaErrors: async () => [],
};

const write = (root: string, file: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};
const gitInit = (dir: string) => {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init"], { cwd: dir, stdio: "pipe" });
};

describe("014-convenciones-frontend pinned version", () => {
  let base: string;
  let home: string;
  let project: string;

  beforeEach(() => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-014-v-")));
    home = path.join(base, "home");
    project = path.join(base, "project");
    fs.mkdirSync(home);
    gitInit(project);
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  const create = async (target: string, sections: Record<string, unknown> = {}) => {
    const config = await readProjectConfig(ports, { template: "react", sections: { git: { init: false }, ...sections } });
    const { notices } = await createProject(ports, config, target);
    return { notices: notices.join("\n"), config: fs.readFileSync(path.join(target, CONFIG), "utf8") };
  };

  it("RF-10.H1: a new project pins the exact version that created it", async () => {
    const { config } = await create(path.join(base, "alone"));
    expect(config).toContain(`\nversion: ${CURRENT}\n`);
  });

  it("RF-10.E1: the version is pinned without the checks too", async () => {
    const { config } = await create(path.join(base, "alone"), { checks: { enabled: false } });
    expect(config).toContain(`\nversion: ${CURRENT}\n`);
  });

  it("RF-16.H1: inside a repository nothing is pinned and the line for the root is given", async () => {
    const { config, notices } = await create(path.join(project, "apps", "web"));
    expect(config).not.toContain("version:");
    expect(notices).toContain(`version: ${CURRENT}`);
  });

  it("RF-16.E1: inside a repository without checks there is no version notice", async () => {
    const { config, notices } = await create(path.join(project, "web"), { checks: { enabled: false } });
    expect(config).not.toContain("version:");
    expect(notices).not.toContain("version");
  });

  // ---- Choosing the version ----

  let commits = 0;
  /** An installed release as rigorkit leaves it; it reports what it was asked and exits with `code`. */
  const install = (version: string, { code = 0, main = true, root = home } = {}) => {
    const commit = String(++commits).padStart(40, "a");
    const release = path.join(root, ".dev-productivity-suite/releases", commit);
    write(release, "package.json", JSON.stringify({ name: "devbooster", version }));
    if (main)
      write(
        release,
        "dist/main.js",
        `process.stdout.write(JSON.stringify({ version: ${JSON.stringify(version)}, args: process.argv.slice(2) }) + "\\n");\nprocess.exitCode = ${code};\n`
      );
    return release;
  };
  const pin = (version: string, file = CONFIG) => write(project, file, `schema: 1\nversion: ${version}\n`);

  const select = async (args: string[], { cwd = project, version = "2.1.0", homeDir = home } = {}) => {
    const output = path.join(base, "output");
    const fd = fs.openSync(output, "w");
    let error = "";
    const code = await runPinnedVersion(args, {
      cwd,
      homeDir,
      version,
      files: new GitRepositoryFiles(),
      reader: new ConfinedFileReader(),
      stderr: text => void (error += text),
      stdio: ["ignore", fd, fd],
    });
    fs.closeSync(fd);
    const out = fs.readFileSync(output, "utf8");
    return { code, out, error, ran: out ? (JSON.parse(out) as { version: string; args: string[] }) : undefined };
  };

  it.each(["check", "run", "config", "explain", "test-rules"])("RF-11.H1: %s runs the pinned version, not the newer one invoked", async command => {
    install("1.5.0");
    install("2.1.0");
    pin("1.5.0");
    const { code, ran } = await select([command]);
    expect(code).toBe(0);
    expect(ran).toEqual({ version: "1.5.0", args: [command] });
  });

  it.each(["create", "brain", "code", "git", "list", "supports", "--version", "--help"])("RF-11.H1: %s uses the invoked version", async command => {
    install("1.5.0");
    pin("1.5.0");
    expect((await select([command])).code).toBeUndefined();
  });

  it("RF-11.E1: the pin of the root applies in a subfolder", async () => {
    install("1.5.0");
    pin("1.5.0");
    fs.mkdirSync(path.join(project, "src/deep"), { recursive: true });
    expect((await select(["check"], { cwd: path.join(project, "src/deep") })).ran?.version).toBe("1.5.0");
  });

  it("RF-11.E1: an explicit --config says its own version", async () => {
    install("1.5.0");
    install("1.6.0");
    pin("1.5.0");
    write(project, "other.yaml", "schema: 1\nversion: 1.6.0\n");
    expect((await select(["check", "--config", "other.yaml"])).ran?.version).toBe("1.6.0");
    expect((await select(["check", "--config=other.yaml"])).ran?.version).toBe("1.6.0");
    expect((await select(["run", "test", "--", "--config", "other.yaml"])).ran?.version).toBe("1.5.0");
  });

  it("RF-11.F1: the output and the exit code are the ones of the pinned version", async () => {
    install("1.5.0", { code: 1 });
    pin("1.5.0");
    const { code, ran } = await select(["check", "--format", "json"]);
    expect(code).toBe(1);
    expect(ran?.args).toEqual(["check", "--format", "json"]);
  });

  it("RF-11.S1: the arguments arrive literal and nothing is run by a shell", async () => {
    install("1.5.0");
    pin("1.5.0");
    const args = ["run", "test", "--", "a b", "; touch injected", '"q"', "$(touch injected)"];
    expect((await select(args)).ran?.args).toEqual(args);
    expect(fs.existsSync(path.join(project, "injected"))).toBe(false);
  });

  it("RF-12.H1: a version that is not installed is named with the command to install it", async () => {
    install("2.1.0");
    pin("9.9.9");
    const { code, error, out } = await select(["check"]);
    expect(code).toBe(2);
    expect(out).toBe("");
    expect(error).toContain("9.9.9");
    expect(error).toContain("rigorkit update --devbooster-version 9.9.9");
  });

  it("RF-12.E1: a half installed version does not count", async () => {
    install("1.5.0", { main: false });
    pin("1.5.0");
    expect((await select(["check"])).code).toBe(2);
  });

  it("RF-12.F1: the task is not run when the version is missing", async () => {
    pin("1.5.0");
    const { code, out } = await select(["run", "test"]);
    expect(code).toBe(2);
    expect(out).toBe("");
  });

  it("RF-12.S1: a missing version is never downloaded", async () => {
    pin("1.5.0");
    expect((await select(["check"])).code).toBe(2);
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it("RF-13.H1: a config without version uses the invoked one", async () => {
    install("1.5.0");
    write(project, CONFIG, "schema: 1\n");
    expect((await select(["check"])).code).toBeUndefined();
  });

  it("RF-13.E1: without a config nothing changes, inside Git or not", async () => {
    install("1.5.0");
    expect((await select(["run", "test"])).code).toBeUndefined();
    const plain = path.join(base, "plain");
    fs.mkdirSync(plain);
    expect((await select(["run", "test"], { cwd: plain })).code).toBeUndefined();
  });

  it("RF-13.H1: a config that cannot be read is left for the invoked version to report", async () => {
    write(project, CONFIG, "schema: [\n");
    expect((await select(["check"])).code).toBeUndefined();
  });

  it("RF-14.H1: the invoked version is used when it satisfies the range", async () => {
    install("2.5.0");
    pin("^2.0.0");
    expect((await select(["check"])).code).toBeUndefined();
  });

  it("RF-14.E1: else the highest installed one that satisfies it", async () => {
    for (const version of ["1.5.9", "1.5.10", "1.5.2", "1.6.0"]) install(version);
    pin("~1.5.0");
    expect((await select(["check"])).ran?.version).toBe("1.5.10");
  });

  it("RF-14.F1: with none that satisfies the range it fails", async () => {
    install("1.5.0");
    pin("^3.0.0");
    const { code, error } = await select(["check"]);
    expect(code).toBe(2);
    expect(error).toContain("^3.0.0");
    expect(error).toContain("rigorkit update --devbooster-version 3.0.0");
  });

  it.each(["2.1.0", "^2.0.0", "~2.1.0", '">=1.2.3"'])("RF-15.H1: %s is admitted", async range => {
    pin(range);
    const { code, error } = await select(["check"]);
    expect(code).toBeUndefined();
    expect(error).toBe("");
  });

  it("RF-15.E1: the version of a package config changes nothing and is still an error", async () => {
    install("1.5.0");
    write(project, CONFIG, "schema: 1\n");
    pin("1.5.0", `packages/a/${CONFIG}`);
    expect((await select(["check"])).code).toBeUndefined();
    const virtual = createVirtualPorts({ [CONFIG]: "schema: 1\n", [`packages/a/${CONFIG}`]: "schema: 1\nversion: 1.5.0\n" });
    const resolved = await new ConfigResolver({ files: virtual.files, reader: virtual.reader!, toolVersion: "2.1.0" }).resolve("/repo", "/repo");
    expect(resolved.errors?.join()).toContain("solo se admite en el config de la raíz");
  });

  it.each(["latest", "1.5", "[1.5.0]"])("RF-15.F1: %s is named and nothing else runs", async value => {
    install("1.5.0");
    pin(value);
    const { code, error, out } = await select(["run", "test"]);
    expect(code).toBe(2);
    expect(out).toBe("");
    expect(error).toContain(value.replace(/[[\]]/g, ""));
  });

  it("RF-15.S1: a path as version is rejected and nothing runs", async () => {
    pin("../../x");
    write(project, "../x/dist/main.js", "process.stdout.write('bad')");
    const { code, error, out } = await select(["check"]);
    expect(code).toBe(2);
    expect(out).toBe("");
    expect(error).toContain("../../x");
  });

  it("RF-15.S1, INV-2: a release inside the project is never run", async () => {
    install("1.5.0", { root: project });
    pin("1.5.0");
    expect((await select(["check"])).code).toBe(2);
    expect((await select(["check"], { homeDir: "." })).code).toBe(2);
  });

  it("RF-15.S1, INV-2: links and folders that are not a release are not run", async () => {
    pin("1.5.0");
    const outside = install("1.5.0", { root: path.join(base, "outside") });
    const releases = path.join(home, ".dev-productivity-suite/releases");
    fs.mkdirSync(releases, { recursive: true });
    fs.symlinkSync(outside, path.join(releases, "b".repeat(40)));
    fs.cpSync(outside, path.join(releases, "not-a-commit"), { recursive: true });
    const linked = path.join(releases, "c".repeat(40));
    write(linked, "package.json", JSON.stringify({ name: "devbooster", version: "1.5.0" }));
    fs.mkdirSync(path.join(linked, "dist"));
    fs.symlinkSync(path.join(outside, "dist/main.js"), path.join(linked, "dist/main.js"));
    const other = path.join(releases, "d".repeat(40));
    write(other, "package.json", JSON.stringify({ name: "other", version: "1.5.0" }));
    write(other, "dist/main.js", "process.stdout.write('bad')");
    const { code, out } = await select(["check"]);
    expect(code).toBe(2);
    expect(out).toBe("");
  });
});
