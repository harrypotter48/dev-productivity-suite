import fs from "node:fs";
import path from "node:path";
import type { ConfigScope, EnvDeclaredRule, FileNamingRule } from "../../domain/entities/CheckConfig.js";
import type { FileReader } from "../../domain/ports/FileReader.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { TypeScriptCodeAnalyzer } from "../../infrastructure/check/TypeScriptCodeAnalyzer.js";
import { YamlComposeParser } from "../../infrastructure/check/YamlComposeParser.js";
import { ConfigResolver } from "../../infrastructure/config/ConfigResolver.js";
import { runCheck, runChecks } from "./run-check.js";

function ports(files: Record<string, string>) {
  const reader: FileReader = {
    read: async (_root, file) => {
      if (!(file in files)) throw new Error("no se pudo leer el archivo");
      return files[file];
    },
  };
  return {
    files: { root: async () => "/repo", list: async () => Object.keys(files) } as RepositoryFiles,
    matcher: new PicomatchMatcher(),
    reader,
    analyzer: new TypeScriptCodeAnalyzer(),
    compose: new YamlComposeParser(),
  };
}
const naming = (over: Partial<FileNamingRule> = {}): FileNamingRule => ({
  id: "naming",
  type: "file-naming",
  severity: "blocker",
  exclude: [],
  include: ["src/**"],
  patterns: ["*.ok.ts"],
  ...over,
});
const scope = (dir: string, layer: string, rules: FileNamingRule[], shadowed: string[] = []): ConfigScope => ({
  dir,
  rules: rules.map(rule => ({ rule, layer, shadowedDirs: shadowed })),
});
const run = (files: Record<string, string>, scopes: ConfigScope[], options: Parameters<typeof runChecks>[3] = {}) =>
  runChecks(ports(files), scopes, "/repo", { today: "2026-11-30", ...options });
const FILES = { "packages/api/src/a.ts": "x", "packages/web/src/b.ts": "x" };

describe("006-check-presets", () => {
  describe("runChecks over scopes", () => {
    it("RF-2.H1: a package scope evaluates relative paths and reports paths from the root", async () => {
      const r = await run(FILES, [scope("packages/api", "packages/api", [naming()])]);
      expect(r.findings.map(f => f.file)).toEqual(["packages/api/src/a.ts"]);
    });

    it("RF-2.E1: the config of one package does not evaluate the files of another", async () => {
      const r = await run(FILES, [scope("packages/api", "packages/api", [naming()])]);
      expect(r.findings.some(f => f.file.startsWith("packages/web"))).toBe(false);
    });

    it("RF-2.F1: a file that does not exist in the package is an error with the full path from the root", async () => {
      const rule = {
        id: "env",
        type: "env-declared",
        severity: "blocker",
        exclude: [],
        manifest: "config/variables.txt",
        columns: ["name", "application", "required", "phase", "secret", "placeholders", "service", "aliases"],
        delimiter: "|",
        sourceDirs: ["src"],
        readers: [],
        excludeDirs: [],
        environments: [{ name: "qa", compose: "qa.yml", services: { api: "b" }, allowEnvFile: false }],
        placeholderPrefixes: [],
        detectSecretLikeValues: true,
      } as EnvDeclaredRule;
      await expect(run(FILES, [{ dir: "packages/api", rules: [{ rule, layer: "packages/api", shadowedDirs: [] }] }])).rejects.toThrow(
        /packages\/api\/config\/variables\.txt/
      );
    });

    it("RF-3.H1: a file gets the rules of the root and of its package, and a file elsewhere only the root's", async () => {
      const root = scope("", "raíz", [naming({ id: "root-rule", include: ["packages/**"] })]);
      const api = scope("packages/api", "packages/api", [naming({ id: "api-rule", patterns: ["*.svc.ts"] })]);
      const r = await run(FILES, [root, api]);
      const byFile = (file: string) => r.findings.filter(f => f.file === file).map(f => f.rule);
      expect(byFile("packages/api/src/a.ts")).toEqual(["api-rule", "root-rule"]);
      expect(byFile("packages/web/src/b.ts")).toEqual(["root-rule"]);
    });

    it("RF-3.E1: a file in a three-level tree gets the rules of the three configs", async () => {
      const scopes = [
        scope("", "raíz", [naming({ id: "r1", include: ["apps/**"] })]),
        scope("apps", "apps", [naming({ id: "r2", include: ["web/**"] })]),
        scope("apps/web", "apps/web", [naming({ id: "r3" })]),
      ];
      const r = await run({ "apps/web/src/x.ts": "x" }, scopes);
      expect(r.findings.map(f => f.rule)).toEqual(["r1", "r2", "r3"]);
    });

    it("RF-3.F1: a package without its own config gets the rules of the root", async () => {
      const r = await run(FILES, [scope("", "raíz", [naming({ include: ["packages/**"] })])]);
      expect(r.findings).toHaveLength(2);
    });

    it("RF-4.H1: a package rule replaces the root rule with the same id inside the package only", async () => {
      const files = { "packages/api/src/a.svc.ts": "x", "packages/web/src/b.svc.ts": "x" };
      const root = scope("", "raíz", [naming({ include: ["packages/**"] })], ["packages/api"]);
      const api = scope("packages/api", "packages/api", [naming({ patterns: ["*.svc.ts"] })]);
      const r = await run(files, [root, api]);
      expect(r.findings.map(f => f.file)).toEqual(["packages/web/src/b.svc.ts"]);
    });

    it("RF-5.H1: a disabled rule is not evaluated and gives a downgrade notice to off", async () => {
      const off = { ...naming(), off: true, reason: "se elimina" } as FileNamingRule;
      const r = await run(FILES, [scope("packages/api", "packages/api", [off])]);
      expect(r.findings).toEqual([]);
      expect(r.notices).toEqual([expect.objectContaining({ kind: "downgrade", rule: "naming", to: "off", reason: "se elimina", layer: "packages/api" })]);
    });

    it("RF-10.H1: the notice of an inherited downgraded rule says which layer it comes from", async () => {
      const soft = naming({ severity: "warn", reason: "suave" });
      const r = await run(FILES, [scope("", "preset devbooster:react-next", [soft])]);
      expect(r.notices[0]).toMatchObject({ kind: "downgrade", layer: "preset devbooster:react-next" });
    });

    it("RF-6.H1: --package limits the findings to that directory and skips unrelated scopes", async () => {
      const scopes = [
        scope("", "raíz", [naming({ id: "root-rule", include: ["packages/**"] })]),
        scope("packages/web", "packages/web", [naming({ id: "web-rule" })]),
      ];
      const r = await run(FILES, scopes, { packageDir: "packages/api" });
      expect(r.findings.map(f => f.file)).toEqual(["packages/api/src/a.ts"]);
    });

    it("RF-6.E1: a trailing slash in --package is normalized", async () => {
      const r = await run(FILES, [scope("", "raíz", [naming({ include: ["packages/**"] })])], { packageDir: "packages/api/" });
      expect(r.findings.map(f => f.file)).toEqual(["packages/api/src/a.ts"]);
    });

    it("RF-6.F1: a --package directory that does not exist is an error naming it", async () => {
      await expect(run(FILES, [scope("", "raíz", [naming()])], { packageDir: "no-existe" })).rejects.toThrow(/no-existe/);
    });

    it.each(["../otro", "/abs/dir"])("RF-6.S1: --package %s outside the root is an error", async value => {
      await expect(run(FILES, [scope("", "raíz", [naming()])], { packageDir: value })).rejects.toThrow();
    });

    it("RF-17.H1 (runtime): the tests of a rule do not change the result of check", async () => {
      const withTests = { ...naming(), tests: [{ name: "x", files: { "src/a.ts": "x" }, expect: [{ file: "src/a.ts" }] }] } as FileNamingRule;
      const a = await run(FILES, [scope("packages/api", "packages/api", [naming()])]);
      const b = await run(FILES, [scope("packages/api", "packages/api", [withTests])]);
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    });

    it("RF-19.H1: a single scope at the root gives exactly the result of runCheck", async () => {
      const rules = [naming({ include: ["packages/**"] })];
      const legacy = await runCheck(ports(FILES), { schema: 1, rules }, "/repo", { today: "2026-11-30" });
      const scoped = await run(FILES, [scope("", "raíz", rules)]);
      expect(JSON.stringify(scoped)).toBe(JSON.stringify(legacy));
      expect(scoped.notices.every(n => n.layer === undefined)).toBe(true);
    });
  });

  describe("built-in presets against the generated templates", () => {
    const templateFiles = (name: string): Record<string, string> => {
      const base = path.resolve(process.cwd(), "templates", name, "files");
      const result: Record<string, string> = {};
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else result[path.relative(base, full).split(path.sep).join("/")] = "x";
        }
      };
      walk(base);
      return result;
    };
    const check = async (name: string, files: Record<string, string>) => {
      const all = {
        ...files,
        ".devbooster/config.yaml": `schema: 1\nextends: devbooster:${name}\nrules:\n  - id: extra\n    type: file-naming\n    include: ["zzz/**"]\n    patterns: ["*"]\n`,
      };
      const p = ports(all);
      const resolved = await new ConfigResolver({ files: p.files, reader: p.reader, toolVersion: "1.0.0" }).resolve("/repo", "/repo");
      expect(resolved.errors).toBeUndefined();
      return runChecks(p, resolved.scopes ?? [], "/repo", { today: "2026-11-30" });
    };

    it("RF-11.H1: a project generated by react-next passes its preset", async () => {
      expect((await check("react-next", templateFiles("react-next"))).findings).toEqual([]);
    });

    it("RF-11.E1: each template passes its own preset", async () => {
      for (const name of ["react", "react-next", "react-vite"]) expect((await check(name, templateFiles(name))).findings).toEqual([]);
    });

    it("RF-11.F1: react-next without app/layout.tsx is a blocker of its structure rule", async () => {
      const files = templateFiles("react-next");
      delete files["app/layout.tsx"];
      const r = await check("react-next", files);
      expect(r.findings).toEqual([expect.objectContaining({ rule: "react-next-structure", file: "app", severity: "blocker" })]);
    });
  });
});
