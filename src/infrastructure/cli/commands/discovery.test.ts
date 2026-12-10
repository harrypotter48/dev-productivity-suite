import type { ConfigScope, FileNamingRule } from "../../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../../domain/ports/RepositoryFiles.js";
import { RULE_CATALOG } from "../../../domain/rules/catalog.js";
import { executeConfig } from "./config/config.js";
import { executeExplain } from "./explain/explain.js";
import { executeList } from "./list/list.js";
import { executeTestRules } from "./test-rules/test-rules.js";
import { createVirtualPorts } from "../../check/virtualPorts.js";

const naming = (over: Record<string, unknown> = {}): FileNamingRule =>
  ({ id: "naming", type: "file-naming", severity: "blocker", exclude: [], include: ["src/**"], patterns: ["*.hook.ts"], ...over }) as FileNamingRule;
const scopes: ConfigScope[] = [
  { dir: "", rules: [{ rule: naming(), layer: "raíz", shadowedDirs: ["packages/api"] }] },
  {
    dir: "packages/api",
    rules: [
      { rule: naming({ severity: "warn", reason: "migración", until: "2026-12-31" }), layer: "packages/api", shadowedDirs: [] },
      { rule: naming({ id: "legacy", off: true, reason: "se elimina" }), layer: "preset devbooster:react", shadowedDirs: [] },
    ],
  },
];
const files: RepositoryFiles = { root: async () => "/repo", list: async () => ["src/a.ts", "packages/api/src/b.ts"] };

function io() {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { stdout: (t: string) => void out.push(t), stderr: (t: string) => void err.push(t) }, out: () => out.join(""), err: () => err.join("") };
}
const ports = { files, resolveConfig: async () => ({ scopes }) };

describe("006-check-presets", () => {
  describe("config command", () => {
    it("RF-14.H1: lists the effective rules of a directory with their layer", async () => {
      const t = io();
      expect(await executeConfig({ path: "packages/api" }, "/repo", ports, t.io)).toBe(0);
      expect(t.out()).toContain("naming");
      expect(t.out()).toContain("file-naming");
      expect(t.out()).toContain("warn");
      expect(t.out()).toContain("packages/api");
    });

    it("RF-14.H1 (root): the root directory shows the root rules", async () => {
      const t = io();
      await executeConfig({}, "/repo", ports, t.io);
      expect(t.out()).toContain("raíz");
      expect(t.out()).not.toContain("legacy");
    });

    it("RF-14.E1: a downgraded and a disabled rule show their reason and until", async () => {
      const t = io();
      await executeConfig({ path: "packages/api", format: "json" }, "/repo", ports, t.io);
      const rules = JSON.parse(t.out()).rules as Array<Record<string, unknown>>;
      expect(rules.find(r => r.id === "naming")).toMatchObject({ severity: "warn", reason: "migración", until: "2026-12-31", layer: "packages/api" });
      expect(rules.find(r => r.id === "legacy")).toMatchObject({ severity: "off", reason: "se elimina", layer: "preset devbooster:react" });
    });

    it("RF-14.F1: a directory that does not exist in the repo is exit 2", async () => {
      const t = io();
      expect(await executeConfig({ path: "no-existe" }, "/repo", ports, t.io)).toBe(2);
      expect(t.err()).toContain("no-existe");
    });

    it("RF-14.S1: a directory outside the root is exit 2 and reads nothing", async () => {
      const t = io();
      expect(await executeConfig({ path: "../fuera" }, "/repo", ports, t.io)).toBe(2);
    });
  });

  describe("list rules and explain", () => {
    it("RF-15.H1: list rules prints the eleven rule types with a description", () => {
      const t = io();
      expect(executeList(["rules"], t.io)).toBe(0);
      expect(RULE_CATALOG).toHaveLength(11);
      for (const entry of RULE_CATALOG) expect(t.out()).toContain(entry.type);
    });

    it("RF-15.E1: list rules --format json is a list with type and description", () => {
      const t = io();
      executeList(["rules", "--format", "json"], t.io);
      const list = JSON.parse(t.out()) as Array<{ type: string; description: string }>;
      expect(list).toHaveLength(11);
      expect(list.every(e => typeof e.type === "string" && e.description.length > 0)).toBe(true);
    });

    it("RF-15.F1: list with anything else is exit 2 with the usage", () => {
      const t = io();
      expect(executeList(["otra-cosa"], t.io)).toBe(2);
      expect(t.err()).toContain("rules");
    });

    it("RF-16.H1: explain prints description, default severity, keys and an example", () => {
      const t = io();
      expect(executeExplain("file-naming", t.io)).toBe(0);
      expect(t.out()).toContain("blocker");
      expect(t.out()).toContain("patterns");
      expect(t.out()).toContain("type: file-naming");
    });

    it("RF-16.E1: explain env-mirror marks mirror as required", () => {
      const t = io();
      executeExplain("env-mirror", t.io);
      expect(t.out()).toMatch(/mirror.*obligatori/i);
    });

    it("RF-16.F1: an unknown type is exit 2 listing the ten valid ones", () => {
      const t = io();
      expect(executeExplain("nada", t.io)).toBe(2);
      for (const entry of RULE_CATALOG) expect(t.err()).toContain(entry.type);
    });
  });

  describe("test-rules command", () => {
    const withTests = (cases: Array<{ name: string; files: Record<string, string>; expect: Array<{ file: string; line?: number }> }>): typeof ports => ({
      files,
      resolveConfig: async () => ({
        scopes: [{ dir: "", rules: [{ rule: { ...naming(), tests: cases } as FileNamingRule, layer: "raíz", shadowedDirs: [] }] }],
      }),
    });
    const run = (p: typeof ports, format?: string) => {
      const t = io();
      return executeTestRules({ format }, "/repo", { ...p, makeTestPorts: createVirtualPorts }, t.io).then(code => ({ code, out: t.out(), err: t.err() }));
    };

    it("RF-18.H1: a failing case and a passing case, both correct, give exit 0", async () => {
      const result = await run(
        withTests([
          { name: "mal nombrado", files: { "src/hooks/useX.ts": "export {};" }, expect: [{ file: "src/hooks/useX.ts", line: 1 }] },
          { name: "bien nombrado", files: { "src/hooks/a.hook.ts": "export {};" }, expect: [] },
        ])
      );
      expect(result.code).toBe(0);
      expect(result.out).toContain("mal nombrado");
      expect(result.out).toContain("bien nombrado");
    });

    it("RF-18.E1: a case with no expected findings and compliant files passes", async () => {
      const result = await run(withTests([{ name: "limpio", files: { "src/a.hook.ts": "export {};" }, expect: [] }]));
      expect(result.code).toBe(0);
    });

    it("RF-18.F1: a case whose expectation does not match fails with the difference and exit 1", async () => {
      const result = await run(withTests([{ name: "espera de más", files: { "src/a.hook.ts": "export {};" }, expect: [{ file: "src/a.hook.ts" }] }]));
      expect(result.code).toBe(1);
      expect(result.out).toContain("espera de más");
      expect(result.out).toMatch(/esperado|obtenido/i);
    });

    it("RF-18.F1 (json): the JSON lists each case with its result", async () => {
      const result = await run(withTests([{ name: "c", files: { "src/a.hook.ts": "x" }, expect: [{ file: "src/a.hook.ts" }] }]), "json");
      const doc = JSON.parse(result.out);
      expect(doc.cases[0]).toMatchObject({ rule: "naming", name: "c", ok: false });
      expect(doc.summary).toEqual({ passed: 0, failed: 1 });
    });

    it("RF-18.S1: a case whose content throws or evals is only analyzed, never executed", async () => {
      const result = await run(withTests([{ name: "hostil", files: { "src/a.hook.ts": 'throw new Error("DO NOT EXECUTE"); eval("process.exit(1)");' }, expect: [] }]));
      expect(result.code).toBe(0);
    });

    it("RF-17.E1 (runtime): rules without tests are simply skipped by test-rules", async () => {
      const result = await run(ports);
      expect(result.code).toBe(0);
      expect(result.out).toContain("0");
    });
  });
});
