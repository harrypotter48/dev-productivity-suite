// 008-check-debt B3 — `test-rules` avisa de las reglas off con casos (RF-8) y `config` etiqueta la rebaja con su capa (RF-9).
// Los IDs RF-n.Xk son los de specs/changes/008-check-debt/spec.md.
import type { ConfigScope, FileNamingRule } from "../../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../../domain/ports/RepositoryFiles.js";
import { createVirtualPorts } from "../../check/virtualPorts.js";
import { executeConfig } from "./config/config.js";
import { executeTestRules } from "./test-rules/test-rules.js";

const naming = (over: Record<string, unknown> = {}): FileNamingRule =>
  ({ id: "naming", type: "file-naming", severity: "blocker", exclude: [], include: ["src/**"], patterns: ["*.hook.ts"], ...over }) as FileNamingRule;
const files: RepositoryFiles = { root: async () => "/repo", list: async () => ["src/a.ts", "packages/api/src/b.ts"] };
const cases = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `caso ${i + 1}`, files: { "src/a.hook.ts": "export {};" }, expect: [] as Array<{ file: string; line?: number }> }));
const io = () => {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { stdout: (t: string) => void out.push(t), stderr: (t: string) => void err.push(t) }, out: () => out.join(""), err: () => err.join("") };
};
const scopesOf = (rules: Array<{ rule: FileNamingRule; layer?: string; severityLayer?: string }>): { files: RepositoryFiles; resolveConfig: () => Promise<{ scopes: ConfigScope[] }> } => ({
  files,
  resolveConfig: async () => ({ scopes: [{ dir: "", rules: rules.map(r => ({ rule: r.rule, layer: r.layer ?? "raíz", shadowedDirs: [] as string[], ...(r.severityLayer ? { severityLayer: r.severityLayer } : {}) })) }] }) as never,
});
const runTestRules = async (p: ReturnType<typeof scopesOf>, format?: string) => {
  const t = io();
  const code = await executeTestRules({ format }, "/repo", { ...p, makeTestPorts: createVirtualPorts }, t.io);
  return { code, out: t.out(), err: t.err() };
};

describe("008-check-debt", () => {
  describe("test-rules warns about off rules with cases", () => {
    it("RF-8.H1: an off rule with two cases is named with its case count and before the summary", async () => {
      const r = await runTestRules(scopesOf([{ rule: naming({ off: true, reason: "se elimina", tests: cases(2) }) }]));
      const line = r.out.split("\n").find(l => /aviso/i.test(l)) ?? "";
      expect(line).toContain("naming");
      expect(line).toContain("2");
      expect(line).toMatch(/no se ejecutaron/);
      expect(r.out.indexOf(line)).toBeLessThan(r.out.indexOf("Casos:"));
    });

    it("RF-8.E1: an off rule without cases gives no warning", async () => {
      const r = await runTestRules(scopesOf([{ rule: naming({ off: true, reason: "se elimina" }) }]));
      expect(r.out).not.toMatch(/aviso/i);
    });

    it("RF-8.F1: the warning is not a failure: exit 0 when the other cases pass", async () => {
      const r = await runTestRules(scopesOf([{ rule: naming({ tests: cases(1) }) }, { rule: naming({ id: "viejo", off: true, reason: "x", tests: cases(1) }) }]));
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/aviso/i);
    });

    it("RF-8.H1 (json): the JSON carries a notices field only when there is a warning", async () => {
      const withWarning = await runTestRules(scopesOf([{ rule: naming({ off: true, reason: "x", tests: cases(2) }) }]), "json");
      expect(JSON.parse(withWarning.out).notices[0]).toMatchObject({ kind: "off-with-cases", rule: "naming", cases: 2 });
      const without = await runTestRules(scopesOf([{ rule: naming({ tests: cases(1) }) }]), "json");
      expect("notices" in JSON.parse(without.out)).toBe(false);
    });

    it("RF-8.S1: control characters of the rule id are neutralized in the warning", async () => {
      const r = await runTestRules(scopesOf([{ rule: naming({ id: "na\u001b[31mming", off: true, reason: "x", tests: cases(1) }) }]));
      expect(r.out).not.toContain("\u001b");
    });
  });

  describe("config labels the downgrade with the layer that declared it", () => {
    it("RF-9.H1 (config): an inherited downgrade names the root, not the package that overrode other fields", async () => {
      const t = io();
      const p = scopesOf([{ rule: naming({ severity: "warn", reason: "migración" }), layer: "packages/api", severityLayer: "raíz" }]);
      expect(await executeConfig({}, "/repo", { files, resolveConfig: p.resolveConfig }, t.io)).toBe(0);
      const line = t.out().split("\n").find(l => l.trimStart().startsWith("naming")) ?? "";
      expect(line).toContain("raíz");
      expect(line).not.toContain("packages/api");
    });

    it("RF-9.E1 (config): a downgrade declared in the package is labelled with the package", async () => {
      const t = io();
      const p = scopesOf([{ rule: naming({ severity: "warn", reason: "migración" }), layer: "packages/api", severityLayer: "packages/api" }]);
      await executeConfig({}, "/repo", { files, resolveConfig: p.resolveConfig }, t.io);
      const line = t.out().split("\n").find(l => l.trimStart().startsWith("naming")) ?? "";
      expect(line).toContain("packages/api");
    });

    it("RF-9.F1 (config): a rule without downgrade shows no downgrade note", async () => {
      const t = io();
      const p = scopesOf([{ rule: naming(), layer: "packages/api" }]);
      await executeConfig({}, "/repo", { files, resolveConfig: p.resolveConfig }, t.io);
      expect(t.out()).not.toContain("rebajada");
    });
  });
});
