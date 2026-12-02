// AMEND-006-A: tests of the fixes found by the independent review of 006-check-presets.
import type { ConfigScope, FileNamingRule, ForbiddenCodeRule } from "../../domain/entities/CheckConfig.js";
import type { FileReader } from "../../domain/ports/FileReader.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { TypeScriptCodeAnalyzer } from "../../infrastructure/check/TypeScriptCodeAnalyzer.js";
import { YamlComposeParser } from "../../infrastructure/check/YamlComposeParser.js";
import { executeList } from "../../infrastructure/cli/commands/list/list.js";
import { mergeLayers } from "./layers.js";
import { runChecks } from "./run-check.js";

const ports = (files: Record<string, string>) => ({
  files: { root: async () => "/repo", list: async () => Object.keys(files) } as RepositoryFiles,
  matcher: new PicomatchMatcher(),
  reader: { read: async (_r: string, f: string) => files[f] } as FileReader,
  analyzer: new TypeScriptCodeAnalyzer(),
  compose: new YamlComposeParser(),
});
const naming = (over: Partial<FileNamingRule> = {}): FileNamingRule => ({
  id: "naming",
  type: "file-naming",
  severity: "blocker",
  exclude: [],
  include: ["src/**"],
  patterns: ["*.ok.ts"],
  ...over,
});
const code = (over: Partial<ForbiddenCodeRule> = {}): ForbiddenCodeRule =>
  ({ id: "code", type: "forbidden-code", severity: "blocker", exclude: [], include: ["src/**"], forbid: { call: ["eval"] }, ...over }) as ForbiddenCodeRule;
const scope = (dir: string, layer: string, rules: Array<FileNamingRule | ForbiddenCodeRule>, shadowed: string[] = []): ConfigScope => ({
  dir,
  rules: rules.map(rule => ({ rule, layer, shadowedDirs: shadowed })),
});
const run = (files: Record<string, string>, scopes: ConfigScope[]) =>
  runChecks(ports(files), scopes, "/repo", { today: "2026-11-30" });

describe("006-check-presets review", () => {
  it("RF-19.F1: an id repeated inside one config is an error, not a silent merge", () => {
    const raw = { id: "a", type: "file-naming", include: ["src/**"], patterns: ["*.ts"] };
    const result = mergeLayers([{ dir: "", file: ".devbooster/config.yaml", layers: [{ origin: "raíz", rules: [raw, raw] }] }]);
    expect(result.errors.join("\n")).toContain('el id "a" está duplicado');
  });

  it("RF-2.H1: ignore.files is relative to the scope of the config", async () => {
    const r = await run(
      { "packages/api/src/legacy/old.ts": "x", "packages/api/src/new.ts": "x" },
      [scope("packages/api", "packages/api", [naming({ ignore: [{ files: ["src/legacy/**"], reason: "legado" }] })])]
    );
    expect(r.findings.map(f => f.file)).toEqual(["packages/api/src/new.ts"]);
  });

  it("RF-10.H1: an inherited downgrade overridden in a package is noticed once", async () => {
    const down = { severity: "warn" as const, reason: "migrando" };
    const r = await run({ "packages/api/src/a.ts": "x" }, [
      scope("", "raíz", [naming(down)], ["packages/api"]),
      scope("packages/api", "packages/api", [naming({ ...down, include: ["src/**/*.ts"] })]),
    ]);
    expect(r.notices?.filter(n => n.kind === "downgrade")).toHaveLength(1);
  });

  it("RF-15.E1: a file that cannot be parsed yields one parse-error with the path from the root", async () => {
    const r = await run({ "packages/api/src/a.ts": "let = = ;" }, [
      scope("", "raíz", [code()]),
      scope("packages/api", "packages/api", [code({ id: "code2" })]),
    ]);
    const errors = r.findings.filter(f => f.rule === "parse-error");
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("packages/api/src/a.ts");
  });

  it("RF-2.F1: folder-structure messages name the folder from the root", async () => {
    const r = await run({ "packages/api/src/domain/x.ts": "x" }, [
      scope("packages/api", "packages/api", [
        { id: "fs", type: "folder-structure", severity: "blocker", exclude: [], folders: ["src/domain"], require: ["index.ts"] } as never,
      ]),
    ]);
    expect(r.findings[0].message).toContain("packages/api/src/domain");
  });

  it("RF-15.F1: list --help is not an error and --format=json is accepted", () => {
    const out: string[] = [];
    const io = { stdout: (t: string) => void out.push(t), stderr: () => undefined };
    expect(executeList(["--help"], io)).toBe(0);
    expect(executeList(["rules", "--format=json"], io)).toBe(0);
    expect(() => JSON.parse(out[out.length - 1])).not.toThrow();
  });
});
