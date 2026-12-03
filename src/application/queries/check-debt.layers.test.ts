// 008-check-debt B3 — capa que declaró una rebaja heredada (RF-9). Los IDs RF-n.Xk son los de specs/changes/008-check-debt/spec.md.
import { mergeLayers, type ConfigDocument, type RawRule } from "./layers.js";

const naming = (over: Record<string, unknown> = {}): RawRule => ({ id: "naming", type: "file-naming", include: ["src/**"], patterns: ["*.ts"], ...over });
const doc = (dir: string, ...rules: RawRule[]): ConfigDocument => ({
  dir,
  file: dir ? `${dir}/.devbooster/config.yaml` : ".devbooster/config.yaml",
  layers: [{ origin: dir === "" ? "raíz" : dir, rules }],
});
type WithSeverityLayer = { severityLayer?: string };
const pkgRule = (result: ReturnType<typeof mergeLayers>) => result.scopes.find(s => s.dir === "packages/api")?.rules[0] as (ReturnType<typeof mergeLayers>["scopes"][number]["rules"][number] & WithSeverityLayer) | undefined;

describe("008-check-debt", () => {
  describe("layer of an inherited downgrade", () => {
    it("RF-9.H1: a package that overrides other fields keeps the root as the layer of the downgrade", () => {
      const result = mergeLayers([doc("", naming({ severity: "warn", reason: "migración" })), doc("packages/api", { id: "naming", patterns: ["*.hook.ts"] })]);
      const rule = pkgRule(result);
      expect(rule?.raw.reason).toBe("migración");
      expect(rule?.layer).toBe("packages/api");
      expect(rule?.severityLayer).toBe("raíz");
    });

    it("RF-9.E1: a package that declares the downgrade itself is the layer of the downgrade", () => {
      const result = mergeLayers([doc("", naming()), doc("packages/api", { id: "naming", severity: "warn", reason: "se elimina" })]);
      expect(pkgRule(result)?.severityLayer).toBe("packages/api");
    });

    it("RF-9.F1: a package that restores blocker leaves no downgrade to label", () => {
      const result = mergeLayers([doc("", naming({ severity: "warn", reason: "migración" })), doc("packages/api", { id: "naming", severity: "blocker" })]);
      const rule = pkgRule(result);
      expect(rule?.raw.severity).toBe("blocker");
      expect("reason" in (rule?.raw ?? {})).toBe(false);
    });
  });
});
