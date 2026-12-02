import { mergeLayers, type ConfigDocument, type RawRule } from "./layers.js";

const naming = (over: Record<string, unknown> = {}): RawRule => ({
  id: "naming",
  type: "file-naming",
  include: ["src/**"],
  patterns: ["*.ts"],
  ...over,
});
const other = (over: Record<string, unknown> = {}): RawRule => ({ id: "other", type: "forbidden-code", include: ["src/**"], forbid: { call: ["eval"] }, ...over });
const doc = (dir: string, ...rules: RawRule[]): ConfigDocument => ({
  dir,
  file: dir ? `${dir}/.devbooster/config.yaml` : ".devbooster/config.yaml",
  layers: [{ origin: dir === "" ? "raíz" : dir, rules }],
});
const scopeOf = (result: ReturnType<typeof mergeLayers>, dir: string) => result.scopes.find(s => s.dir === dir);

describe("006-check-presets", () => {
  describe("layers", () => {
    it("RF-3.H1: the root keeps its rules and a package adds its own", () => {
      const result = mergeLayers([doc("", naming()), doc("packages/api", other())]);
      expect(result.errors).toEqual([]);
      expect(scopeOf(result, "")?.rules.map(r => r.raw.id)).toEqual(["naming"]);
      expect(scopeOf(result, "packages/api")?.rules.map(r => r.raw.id)).toEqual(["other"]);
    });

    it("RF-3.E1: three levels each keep their own rules", () => {
      const result = mergeLayers([doc("", naming()), doc("apps", other({ id: "apps-rule" })), doc("apps/web", other({ id: "web-rule" }))]);
      expect(result.scopes.map(s => [s.dir, s.rules.map(r => r.raw.id)])).toEqual([
        ["", ["naming"]],
        ["apps", ["apps-rule"]],
        ["apps/web", ["web-rule"]],
      ]);
    });

    it("RF-3.F1: a package without its own config adds no scope", () => {
      const result = mergeLayers([doc("", naming())]);
      expect(result.scopes.map(s => s.dir)).toEqual([""]);
    });

    it("RF-4.H1: a package redeclaring an id replaces it there and shadows it for the root rule", () => {
      const result = mergeLayers([doc("", naming()), doc("packages/api", naming({ patterns: ["*.service.ts"] }))]);
      expect(scopeOf(result, "packages/api")?.rules[0].raw.patterns).toEqual(["*.service.ts"]);
      expect(scopeOf(result, "")?.rules[0].shadowedDirs).toEqual(["packages/api"]);
    });

    it("RF-4.E1: a package that changes only the severity keeps the other fields of the inherited rule", () => {
      const result = mergeLayers([doc("", naming()), doc("packages/api", { id: "naming", severity: "warn", reason: "migración" })]);
      expect(scopeOf(result, "packages/api")?.rules[0].raw).toMatchObject({
        type: "file-naming",
        include: ["src/**"],
        patterns: ["*.ts"],
        severity: "warn",
        reason: "migración",
      });
    });

    it("RF-4.F1: a package redeclaring an id with another type is an error naming the id and both configs", () => {
      const result = mergeLayers([doc("", naming()), doc("packages/api", { id: "naming", type: "forbidden-code" })]);
      const text = result.errors.join("\n");
      expect(text).toContain("naming");
      expect(text).toContain(".devbooster/config.yaml");
      expect(text).toContain("packages/api/.devbooster/config.yaml");
    });

    it("RF-5.H1: severity off in a package is kept in its merged rule and shadows the root rule", () => {
      const result = mergeLayers([doc("", naming()), doc("packages/api", { id: "naming", severity: "off", reason: "se elimina" })]);
      expect(scopeOf(result, "packages/api")?.rules[0].raw.severity).toBe("off");
      expect(scopeOf(result, "")?.rules[0].shadowedDirs).toEqual(["packages/api"]);
    });

    it("RF-5.E1: a package can turn off a rule that only exists in a preset layer", () => {
      const withPreset: ConfigDocument = {
        dir: "",
        file: ".devbooster/config.yaml",
        layers: [
          { origin: "preset devbooster:react", rules: [naming({ id: "react-structure" })] },
          { origin: "raíz", rules: [{ id: "react-structure", severity: "off", reason: "no aplica" }] },
        ],
      };
      const rule = mergeLayers([withPreset]).scopes[0].rules[0];
      expect(rule.raw).toMatchObject({ type: "file-naming", severity: "off" });
      expect(rule.layer).toBe("raíz");
    });

    it("RF-8.H1 (layers): a later layer replaces by id the rules of an earlier one", () => {
      const layered: ConfigDocument = {
        dir: "",
        file: ".devbooster/config.yaml",
        layers: [
          { origin: "preset a", rules: [naming({ patterns: ["*.a.ts"] })] },
          { origin: "preset b", rules: [naming({ patterns: ["*.b.ts"] })] },
          { origin: "raíz", rules: [other()] },
        ],
      };
      const rules = mergeLayers([layered]).scopes[0].rules;
      expect(rules.map(r => [r.raw.id, r.layer])).toEqual([["naming", "preset b"], ["other", "raíz"]]);
      expect(rules[0].raw.patterns).toEqual(["*.b.ts"]);
    });

    it("RF-10.E1: overriding the severity of a preset rule also drops the inherited reason and until", () => {
      const layered: ConfigDocument = {
        dir: "",
        file: ".devbooster/config.yaml",
        layers: [
          { origin: "preset devbooster:react", rules: [naming({ severity: "warn", reason: "suave", until: "2027-01-01" })] },
          { origin: "raíz", rules: [{ id: "naming", severity: "blocker" }] },
        ],
      };
      const raw = mergeLayers([layered]).scopes[0].rules[0].raw;
      expect(raw.severity).toBe("blocker");
      expect(raw).not.toHaveProperty("reason");
      expect(raw).not.toHaveProperty("until");
    });
  });
});
