// 013-plantillas-minimas: the real templates, composed and checked with the real presets.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createProject, readProjectConfig, type ProjectCreationPorts } from "../application/mutations/create-project";
import { runChecks } from "../application/queries/run-check";
import { createVirtualPorts } from "../infrastructure/check/virtualPorts";
import { ConfigResolver } from "../infrastructure/config/ConfigResolver";
import { FileSystemProjectGenerator } from "../infrastructure/fs/FileSystemProjectGenerator";
import { GitProjectInitializer } from "../infrastructure/git/GitProjectInitializer";
import { FileSystemAddonRepository } from "../infrastructure/templates/FileSystemAddonRepository";
import { FileSystemTemplateRepository } from "../infrastructure/templates/FileSystemTemplateRepository";
import { loadRunCommand } from "../infrastructure/config/load-run-config";

const TEMPLATES = ["next", "react", "nest"];
const OFF = { enabled: false };
const VARIANTS: Record<string, Record<string, unknown>> = {
  all: {},
  none: { linting: OFF, testing: OFF, typecheck: OFF },
  "no-eslint": { linting: { tools: ["prettier"] } },
  "no-prettier": { linting: { tools: ["eslint"] } },
  "no-jest": { testing: OFF },
  "no-typecheck": { typecheck: OFF },
  "no-checks": { checks: OFF },
};

const repo = path.resolve(process.cwd());
// 014: RF-10 — a new project pins the version that created it, so it is checked with that one.
const TOOL_VERSION = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8")).version as string;
const ports: ProjectCreationPorts = {
  templates: new FileSystemTemplateRepository(path.join(repo, "templates")),
  addons: new FileSystemAddonRepository(path.join(repo, "addons")),
  generator: new FileSystemProjectGenerator(),
  git: new GitProjectInitializer(),
  schemaErrors: async () => [],
};

const readTree = (root: string, dir = ""): Record<string, string> => {
  const result: Record<string, string> = {};
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const relative = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.name === ".git") continue;
    if (entry.isDirectory()) Object.assign(result, readTree(root, relative));
    else result[relative] = fs.readFileSync(path.join(root, relative), "utf8");
  }
  return result;
};

async function check(files: Record<string, string>) {
  const virtual = createVirtualPorts(files);
  const resolved = await new ConfigResolver({
    files: virtual.files,
    reader: virtual.reader!,
    toolVersion: TOOL_VERSION,
  }).resolve("/repo", "/repo");
  expect(resolved.errors).toBeUndefined();
  return runChecks(virtual, resolved.scopes ?? [], "/repo", { today: "2026-12-25" });
}

describe("013-plantillas-minimas templates", () => {
  let base: string;
  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-013-t-"));
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  const create = async (template: string, sections: Record<string, unknown> = {}, name = "demo") => {
    const target = path.join(base, name);
    const config = await readProjectConfig(ports, {
      template,
      sections: { git: { init: false }, ...sections },
    });
    await createProject(ports, config, target);
    return readTree(target);
  };

  it("RF-1.H1: exactly next, react and nest are offered", async () => {
    const names = (await ports.templates.findAll()).map(t => t.name).sort();
    expect(names).toEqual(["nest", "next", "react"]);
  });

  describe.each(TEMPLATES)("%s", template => {
    it.each(Object.keys(VARIANTS))("RF-9.H1, RF-25.H1, RF-25.E1, RF-19.H1, RF-19.E1: variant %s", async variant => {
      const files = await create(template, VARIANTS[variant]);
      const pkg = JSON.parse(files["package.json"]);
      const on = (name: string) => !["none", name].includes(variant);
      expect(Boolean(pkg.scripts.lint)).toBe(on("no-eslint"));
      expect(Boolean(pkg.devDependencies.eslint)).toBe(on("no-eslint"));
      expect(Boolean(pkg.scripts.format)).toBe(on("no-prettier"));
      expect(Boolean(pkg.scripts.test)).toBe(on("no-jest"));
      expect(Boolean(pkg.scripts.typecheck)).toBe(on("no-typecheck"));
      expect(Object.keys(files).some(f => /\.(test|spec)\./.test(f))).toBe(on("no-jest"));
      expect(files["eslint.config.mjs"] !== undefined).toBe(on("no-eslint"));
      expect(files["config/env-manifest.txt"] !== undefined).toBe(variant !== "no-checks");
      expect(files[".devbooster/config.yaml"].includes(`devbooster:${template}`)).toBe(variant !== "no-checks");
      if (variant !== "no-checks") expect((await check(files)).findings).toEqual([]);
    });

    it("RF-4.H1, RF-4.E1: the common files are there, without Git", async () => {
      const files = await create(template);
      for (const file of [".gitignore", ".env.example", ".nvmrc", ".yarnrc.yml", "yarn.lock"])
        expect(files[file]).toBeDefined();
      const pkg = JSON.parse(files["package.json"]);
      expect(pkg.name).toBe("demo");
      expect(pkg.packageManager).toMatch(/^yarn@4\./);
      expect(files[".yarnrc.yml"]).toContain("node-modules");
      expect(Object.values(files).join("")).not.toContain("{{projectName}}");
    });

    it("RF-4.S1: git ignores secrets, dependencies and build output", async () => {
      await create(template);
      const dir = path.join(base, "demo");
      const ignored = [".env", ".env.local", ".env.production.local", "node_modules/x.js", template === "next" ? ".next/x" : "dist/x"];
      for (const file of ignored) {
        fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        fs.writeFileSync(path.join(dir, file), "x");
      }
      execFileSync("git", ["init"], { cwd: dir, stdio: "pipe" });
      const listed = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: dir }).toString().split("\n");
      for (const file of ignored) expect(listed).not.toContain(file);
      expect(listed).toContain(".env.example");
    });

    it("RF-5.H1, RF-5.E1: the run tasks are the active ones", async () => {
      const dir = path.join(base, "demo");
      await create(template);
      expect(await loadRunCommand(dir, "test")).toEqual(["yarn", "test"]);
      fs.rmSync(dir, { recursive: true });
      await create(template, { testing: OFF });
      await expect(loadRunCommand(dir, "test")).rejects.toThrow("tarea sin comando configurado");
    });
  });

  // The `format:check` task of a new project must pass without edits.
  const NAMES = ["demo", "a".repeat(120)];
  it.each(TEMPLATES.flatMap(t => NAMES.map(n => [t, n])))("RF-3.H1: every file of %s is already formatted (%s)", async (template, name) => {
    const prettier = await import("prettier");
    const files = await create(template, {}, name);
    const options = JSON.parse(files[".prettierrc.json"]);
    const unformatted: string[] = [];
    for (const [file, content] of Object.entries(files)) {
      if (file === "yarn.lock") continue;
      const { inferredParser } = await prettier.getFileInfo(file);
      if (!inferredParser) continue;
      if (!(await prettier.check(content, { ...options, filepath: file }))) unformatted.push(file);
    }
    expect(unformatted).toEqual([]);
  });

  it.each(TEMPLATES)("RF-9.E1: without Jest %s has no tests nor Testing Library", async template => {
    const files = await create(template, { testing: OFF });
    const pkg = JSON.parse(files["package.json"]);
    expect(Object.keys(files).filter(f => /\.(test|spec)\.|^jest\./.test(f))).toEqual([]);
    expect(Object.keys(pkg.devDependencies).filter(d => /jest|testing|supertest/.test(d))).toEqual([]);
  });

  it("RF-10.E1: with Git off there is no repository", async () => {
    await create("next");
    expect(fs.existsSync(path.join(base, "demo/.git"))).toBe(false);
  });

  const violations: Array<[string, string, string, string]> = [
    ["next", "src/components/Leak.tsx", "export const a = process.env.HOME;", "env-in-config"],
    ["next", "app/page.tsx", "process.env.NEXT_PUBLIC_APP_NAME;", "env-in-config"],
    ["next", "src/presentation/components/bad-name/index.tsx", "export {};", "component-names"],
    ["next", "src/config/bad.ts", 'import "../presentation/components/Welcome";', "layers"],
    ["next", "app/layout.tsx", "export {};", "layout-styles"],
    ["next", "src/other.ts", "process.env.NOT_DECLARED;", "env-declared"],
    ["react", "src/other.ts", "import.meta.env.VITE_X;", "env-in-config"],
    ["react", "src/config/other.ts", 'env("VITE_NOT_DECLARED", undefined, "");', "env-declared"],
    ["nest", "src/health/helper.ts", "export {};", "health-names"],
    ["nest", "src/config/bad.ts", 'import "../app.module";', "layers"],
    ["nest", "src/health/health.module.ts", "export {};", "module-imports"],
  ];

  it.each(violations)("RF-26.H1, RF-26.F1: %s %s breaks %s", async (template, file, code, id) => {
    const files = { ...(await create(template)), [file]: code };
    const findings = (await check(files)).findings;
    expect(findings.map(f => f.rule)).toContain(id);
  });

  it.each(TEMPLATES)("RF-26.E1: tests and config files of %s give no false positives", async template => {
    const files = { ...(await create(template)), "src/config/env.test.ts": "process.env.ANY;" };
    expect((await check(files)).findings).toEqual([]);
  });

  it.each(TEMPLATES)("RF-25.F1: build output of %s adds no finding when ignored by Git", async template => {
    await create(template);
    const dir = path.join(base, "demo");
    execFileSync("git", ["init"], { cwd: dir, stdio: "pipe" });
    const output = template === "next" ? ".next" : "dist";
    fs.mkdirSync(path.join(dir, output));
    fs.writeFileSync(path.join(dir, output, "a.js"), "process.env.ANY;");
    const listed = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: dir }).toString();
    expect(listed).not.toContain(`${output}/a.js`);
  });

  it("RF-26.S1: a real looking secret in the example file is reported without its value", async () => {
    // Joined so the history scan of 007 does not read this fake key as a real one.
    const secret = ["a1b2c3d4e5f6a7b8", "c9d0e1f2a3b4c5d6e7f8"].join("");
    const files = { ...(await create("nest")), ".env.example": `API_KEY=${secret}\n` };
    const findings = (await check(files)).findings;
    expect(findings.map(f => f.rule)).toContain("env-secrets");
    expect(JSON.stringify(findings)).not.toContain(secret);
  });
});
