import type { CheckConfig, WorkspaceDepsRule } from "../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { TypeScriptCodeAnalyzer } from "../../infrastructure/check/TypeScriptCodeAnalyzer.js";
import { YamlComposeParser } from "../../infrastructure/check/YamlComposeParser.js";
import { runCheck } from "./run-check.js";

const EXCLUDES = ["node_modules", ".git", ".next", ".turbo", "dist", "build", "coverage"];

function ports(files: Record<string, string>, outside: string[] = []) {
  return {
    files: { root: async () => "/repo", list: async () => Object.keys(files) } as RepositoryFiles,
    matcher: new PicomatchMatcher(),
    reader: {
      read: async (_root: string, file: string) => {
        if (outside.includes(file)) throw new Error("el archivo resuelve fuera del repositorio");
        if (!(file in files)) throw new Error("no se pudo leer el archivo");
        return files[file];
      },
    },
    analyzer: new TypeScriptCodeAnalyzer(),
    compose: new YamlComposeParser(),
  };
}

const rule = (over: Partial<WorkspaceDepsRule> = {}): WorkspaceDepsRule => ({
  id: "ws-deps",
  type: "workspace-deps",
  severity: "blocker",
  exclude: [],
  packageGroups: ["workspaces"],
  internalPrefixes: ["@acme/"],
  sourceDirs: ["src", "app"],
  excludeDirs: EXCLUDES,
  ...over,
});
const run = (files: Record<string, string>, over: Partial<WorkspaceDepsRule> = {}, outside: string[] = []) =>
  runCheck(ports(files, outside), { schema: 1, rules: [rule(over)] } as CheckConfig, "/repo");

const make = (source: string, pkg: Record<string, unknown> = {}, more: Record<string, string> = {}) => ({
  "workspaces/api/package.json": JSON.stringify({ name: "@acme/api", ...pkg }),
  "workspaces/api/src/index.ts": source,
  "workspaces/shared/package.json": '{"name":"@acme/shared"}',
  ...more,
});
const API = "workspaces/api/src/index.ts";

describe("004-check-integrated-rules", () => {
  describe("workspace-deps (qagate: workspace-dependencies-plugin.spec.ts)", () => {
    it("RF-1.H1: subdirectories with a package.json of every group are packages", async () => {
      const files = {
        "apps/web/package.json": '{"name":"@acme/web"}',
        "apps/web/src/a.ts": 'import "@acme/ui";',
        "libs/ui/package.json": '{"name":"@acme/ui"}',
        "libs/ui/src/b.ts": 'import "@acme/web";',
      };
      const r = await run(files, { packageGroups: ["apps", "libs"] });
      expect(r.findings.map(f => f.file)).toEqual(["apps/web/src/a.ts", "libs/ui/src/b.ts"]);
    });

    it("RF-1.E1: a group subdirectory without package.json is not a package", async () => {
      const files = {
        "apps/web/package.json": '{"name":"@acme/web"}',
        "apps/web/src/a.ts": "export {};",
        "apps/docs/src/x.ts": 'import "@acme/ui";',
      };
      expect((await run(files, { packageGroups: ["apps"] })).findings).toEqual([]);
    });

    it("RF-1.F1: a package.json at the root of the group is not a package", async () => {
      const files = {
        "apps/package.json": '{"name":"@acme/root"}',
        "apps/web/package.json": '{"name":"@acme/web"}',
        "apps/web/src/a.ts": 'import "@acme/root";',
      };
      expect((await run(files, { packageGroups: ["apps"], internalPrefixes: [] })).findings).toEqual([]);
    });

    it("RF-2.H1: subpath imports are reported once with the importing file and line", async () => {
      const r = await run(make('\nimport { a } from "@acme/shared/a";\nexport { b } from "@acme/shared/b";'));
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0]).toMatchObject({ file: API, line: 2, rule: "ws-deps" });
      expect(r.findings[0].message).toContain("@acme/shared");
    });

    it.each(["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])("RF-2.E1: %s accepts the dependency", async field => {
      const r = await run(make('import "@acme/shared";', { [field]: { "@acme/shared": "workspace:*" } }));
      expect(r.findings).toEqual([]);
    });

    it("RF-2.E2: require, dynamic import, re-export and import-equals are found", async () => {
      const source = 'const a = require("@acme/one");\nimport("@acme/two");\nexport * from "@acme/three";\nimport q = require("@acme/four");';
      expect((await run(make(source))).findings.map(f => f.line)).toEqual([1, 2, 3, 4]);
    });

    it("RF-2.E3: test files are scanned too", async () => {
      const r = await run(make("", {}, { "workspaces/api/src/unit.spec.ts": 'import "@acme/test-utils";' }));
      expect(r.findings[0].file).toBe("workspaces/api/src/unit.spec.ts");
    });

    it("RF-2.F1: comments, strings, external packages and self imports are not dependencies", async () => {
      const source = '// import "@acme/not-real";\nconst x = \'require("@acme/string")\';\nimport "react";\nimport "@acme/api/subpath";';
      expect((await run(make(source))).findings).toEqual([]);
    });

    it("RF-3.H1: a deep import is identified by its package name", async () => {
      const r = await run(make('import "@acme/shared/deep/path";'));
      expect(r.findings[0].message).toContain("@acme/shared");
      expect(r.findings[0].message).not.toContain("deep/path");
    });

    it("RF-3.E1: an unscoped import is identified by its first segment", async () => {
      const files = make('import "shared/helpers";', {}, { "workspaces/shared/package.json": '{"name":"shared"}' });
      const r = await run(files, { internalPrefixes: [] });
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0].message).toContain("shared");
    });

    it("RF-3.F1: an external package is not internal", async () => {
      expect((await run(make('import "react";'))).findings).toEqual([]);
    });

    it("RF-4.H1: files under a generated folder are skipped", async () => {
      const files = make("", {}, { "workspaces/api/src/node_modules/lib/index.js": 'require("@acme/ignored");' });
      expect((await run(files)).findings).toEqual([]);
    });

    it("RF-4.E1: a custom excludeDirs skips its folders", async () => {
      const files = make("", {}, { "workspaces/api/src/generated/x.ts": 'import "@acme/zzz";' });
      expect((await run(files, { excludeDirs: ["generated"] })).findings).toEqual([]);
    });

    it("RF-4.F1: only folder names count; a file named like an excluded folder is analyzed", async () => {
      const files = make("", {}, { "workspaces/api/src/node_modules.ts": 'import "@acme/zzz";' });
      expect((await run(files)).findings.map(f => f.file)).toEqual(["workspaces/api/src/node_modules.ts"]);
    });

    it("RF-5.H1: without prefixes a workspace package is detected by its name", async () => {
      const files = make('import "shared/helpers";', {}, { "workspaces/shared/package.json": '{"name":"shared"}' });
      expect((await run(files, { internalPrefixes: [] })).findings).toHaveLength(1);
    });

    it("RF-5.E1: a prefix alone makes an import internal", async () => {
      expect((await run(make('import "@acme/other";'))).findings).toHaveLength(1);
    });

    it("RF-5.F1: an import that matches neither a package nor a prefix is not internal", async () => {
      expect((await run(make('import "@other/x";'))).findings).toEqual([]);
    });

    it("RF-6.H1: no packages in the groups is an error", async () => {
      await expect(run({ "workspaces/readme.md": "x" })).rejects.toThrow(/paquetes/);
    });

    it("RF-6.E1: a group that does not exist is an error naming the group", async () => {
      await expect(run(make(""), { packageGroups: ["absent"] })).rejects.toThrow(/absent/);
    });

    it("RF-6.F1: a package.json that is not JSON is an error naming the file", async () => {
      await expect(run(make("", {}, { "workspaces/api/package.json": "not-json" }))).rejects.toThrow(/workspaces\/api\/package.json/);
    });

    it("RF-6.F1 (name): a package.json without a text name is an error", async () => {
      await expect(run(make("", {}, { "workspaces/api/package.json": "{}" }))).rejects.toThrow(/name/);
    });

    it("RF-6.S1: a package.json that resolves outside the repository is an error, not read", async () => {
      await expect(run(make(""), {}, ["workspaces/api/package.json"])).rejects.toThrow(/fuera del repositorio/);
    });
  });
});
