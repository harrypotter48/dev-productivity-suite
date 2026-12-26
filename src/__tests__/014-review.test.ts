// 014-convenciones-frontend: regressions of the independent reviews.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { runChecks } from "../application/queries/run-check";
import { PicomatchMatcher } from "../infrastructure/check/PicomatchMatcher";
import { TsconfigModuleResolver } from "../infrastructure/check/TsconfigModuleResolver";
import { TypeScriptCodeAnalyzer } from "../infrastructure/check/TypeScriptCodeAnalyzer";
import { TypeScriptImportParser } from "../infrastructure/check/TypeScriptImportParser";
import { createVirtualPorts } from "../infrastructure/check/virtualPorts";
import { ConfigResolver } from "../infrastructure/config/ConfigResolver";
import { ConfinedFileReader } from "../infrastructure/fs/ConfinedFileReader";
import { GitRepositoryFiles } from "../infrastructure/git/GitRepositoryFiles";
import { runPinnedVersion } from "../infrastructure/version/run-pinned-version";

const write = (root: string, file: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};

describe("014-convenciones-frontend review", () => {
  let base: string;
  let project: string;

  beforeEach(() => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-014-r-")));
    project = path.join(base, "project");
    fs.mkdirSync(project);
    execFileSync("git", ["init"], { cwd: project, stdio: "pipe" });
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  const install = (home: string) => {
    const release = path.join(home, ".dev-productivity-suite/releases", "a".repeat(40));
    write(release, "package.json", JSON.stringify({ name: "devbooster", version: "1.5.0" }));
    write(release, "dist/main.js", 'process.stdout.write("ran");\n');
  };
  const select = async (args: string[], homeDir: string, cwd = project) => {
    const output = path.join(base, "output");
    const fd = fs.openSync(output, "w");
    let error = "";
    const code = await runPinnedVersion(args, {
      cwd,
      homeDir,
      version: "2.1.0",
      files: new GitRepositoryFiles(),
      reader: new ConfinedFileReader(),
      stderr: text => void (error += text),
      stdio: ["ignore", fd, fd],
    });
    fs.closeSync(fd);
    return { code, error, out: fs.readFileSync(output, "utf8") };
  };

  it("INV-2: a home inside the repository never gives a release to run", async () => {
    write(project, ".devbooster/config.yaml", "schema: 1\nversion: 1.5.0\n");
    fs.mkdirSync(path.join(project, "src"));
    for (const home of [project, path.join(project, "ci-home"), path.join(project, "..ci")]) {
      install(home);
      for (const cwd of [project, path.join(project, "src")]) {
        const { code, out } = await select(["check"], home, cwd);
        expect(code).toBe(2);
        expect(out).toBe("");
      }
    }
    fs.symlinkSync(project, path.join(base, "linked-home"));
    expect((await select(["check"], path.join(base, "linked-home"))).out).toBe("");
  });

  it("INV-2: a relative home is ignored even when it holds a release", async () => {
    write(project, ".devbooster/config.yaml", "schema: 1\nversion: 1.5.0\n");
    const home = path.join(base, "home");
    install(home);
    expect((await select(["check"], home)).out).toBe("ran");
    const { code, out } = await select(["check"], path.relative(process.cwd(), home));
    expect(code).toBe(2);
    expect(out).toBe("");
  });

  it.each([
    ["its own aliases", { compilerOptions: { paths: { "@/*": ["./src/*"] } } }, undefined],
    ["a base at the root", { extends: "../../tsconfig.base.json" }, "tsconfig.base.json"],
    ["the config of the root", undefined, "tsconfig.json"],
  ])("RF-9.F1: in a package the route is checked with %s", async (_name, own, shared) => {
    const app = "apps/web";
    const card = "src/presentation/components/Card/index.tsx";
    const files: Record<string, string> = {
      ".devbooster/config.yaml": "schema: 1\nextends: devbooster:next\n",
      ...(own ? { "tsconfig.json": JSON.stringify(own) } : {}),
      "app/layout.tsx": 'import "./globals.css";\n',
      "app/globals.css": "",
      "app/page.tsx": [
        'import type { Metadata } from "next";',
        'import Card from "@/presentation/components/Card";',
        'import HomePage from "../src/presentation/pages/HomePage";',
        "",
      ].join("\n"),
      "src/config/env.ts": "export {};\n",
      "src/presentation/pages/HomePage/index.tsx": "export {};\n",
      [card]: "export {};\n",
      "config/env-manifest.txt": "",
      ".env.example": "",
    };
    if (shared)
      write(project, shared, JSON.stringify({ compilerOptions: { paths: { "@/*": [`./${app}/src/*`] } } }));
    for (const [file, content] of Object.entries(files)) write(project, `${app}/${file}`, content);
    const reader = new ConfinedFileReader();
    const ports = {
      files: new GitRepositoryFiles(),
      reader,
      matcher: new PicomatchMatcher(),
      parser: new TypeScriptImportParser(),
      analyzer: new TypeScriptCodeAnalyzer(),
      resolver: new TsconfigModuleResolver(reader),
    };
    const resolved = await new ConfigResolver({ files: ports.files, reader, toolVersion: "2.0.0" }).resolve(project, project);
    const { findings } = await runChecks(ports, resolved.scopes ?? [], project, { today: "2026-12-25" });
    expect(findings).toEqual([
      expect.objectContaining({ rule: "page-composes", file: `${app}/app/page.tsx`, line: 2 }),
    ]);
  });

  it("RF-9.E1: a package rule written by name still blocks an alias that leads out of the package", async () => {
    write(project, "tsconfig.json", JSON.stringify({ compilerOptions: { paths: { "@acme/*": ["./packages/*"] } } }));
    write(project, "packages/db/index.ts", "export {};\n");
    write(project, "apps/web/a.ts", 'import "@acme/db";\nimport "@acme/db/client";\n');
    write(project, "apps/web/.devbooster/config.yaml", 'schema: 1\nrules:\n  - id: no-db\n    type: import-boundaries\n    from: ["**"]\n    to: ["@acme/db"]\n');
    const reader = new ConfinedFileReader();
    const ports = {
      files: new GitRepositoryFiles(),
      reader,
      matcher: new PicomatchMatcher(),
      parser: new TypeScriptImportParser(),
      resolver: new TsconfigModuleResolver(reader),
    };
    const resolved = await new ConfigResolver({ files: ports.files, reader, toolVersion: "2.0.0" }).resolve(project, project);
    const { findings } = await runChecks(ports, resolved.scopes ?? [], project, { today: "2026-12-25" });
    expect(findings.map(f => [f.rule, f.file, f.line])).toEqual([
      ["no-db", "apps/web/a.ts", 1],
      ["no-db", "apps/web/a.ts", 2],
    ]);
  });

  it.each(["__tests__", "__mocks__"])("RF-6.E1: what is inside %s is test code", async folder => {
    const virtual = createVirtualPorts({
      ".devbooster/config.yaml": "schema: 1\nextends: devbooster:react\n",
      [`src/presentation/shared/hooks/${folder}/useRender.tsx`]: "export {};\n",
      "config/env-manifest.txt": "",
      ".env.example": "",
    });
    const resolved = await new ConfigResolver({ files: virtual.files, reader: virtual.reader!, toolVersion: "2.0.0" }).resolve("/repo", "/repo");
    const { findings } = await runChecks(virtual, resolved.scopes ?? [], "/repo", { today: "2026-12-25" });
    expect(findings.filter(f => f.file.startsWith("src/presentation/shared/"))).toEqual([]);
  });

  it("RF-12.F1: run does not go on when the pin cannot be read", async () => {
    write(base, "outside.yaml", "schema: 1\nversion: 1.5.0\nrun:\n  test: [node, -v]\n");
    fs.mkdirSync(path.join(project, ".devbooster"));
    fs.symlinkSync(path.join(base, "outside.yaml"), path.join(project, ".devbooster/config.yaml"));
    const home = path.join(base, "home");
    const { code, error } = await select(["run", "test"], home);
    expect(code).toBe(2);
    expect(error).toContain("config.yaml");
    // The other commands report the file by themselves.
    expect((await select(["check"], home)).code).toBeUndefined();
  });

  it.each(["next", "react"])("RF-6.H1: in %s a .tsx file with the suffix of its folder is right", async template => {
    const names = ["hooks/a.hook", "types/a.type", "constants/a.constant", "helpers/a.helper", "stores/a.store"];
    const virtual = createVirtualPorts({
      ".devbooster/config.yaml": `schema: 1\nextends: devbooster:${template}\n`,
      // The environment rules of the preset read these two.
      "config/env-manifest.txt": "",
      ".env.example": "",
      // `next` also reads the environment of `app`; only the findings of `shared` matter here.
      "app/layout.tsx": "export {};\n",
      ...Object.fromEntries(names.map(n => [`src/presentation/shared/${n}.tsx`, "export {};\n"])),
    });
    const resolved = await new ConfigResolver({ files: virtual.files, reader: virtual.reader!, toolVersion: "2.0.0" }).resolve("/repo", "/repo");
    const { findings } = await runChecks(virtual, resolved.scopes ?? [], "/repo", { today: "2026-12-25" });
    expect(findings.filter(f => f.file.startsWith("src/presentation/shared/"))).toEqual([]);
  });
});
