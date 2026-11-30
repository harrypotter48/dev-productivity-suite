import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCheckConfig } from "./CheckConfigLoader.js";

let root: string;
const load = async (body: string) => {
  fs.mkdirSync(path.join(root, ".devbooster"), { recursive: true });
  fs.writeFileSync(path.join(root, ".devbooster", "config.yaml"), `schema: 1\nrules:\n${body}`);
  return loadCheckConfig(root, root);
};
const errorsOf = async (body: string) => ((await load(body)).errors ?? []).join("\n");
const RULE = (extra = "") => `  - id: a
    type: file-naming
    include: ["src/**"]
    patterns: ["*.ts"]
${extra}`;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-adoption-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("005-check-adoption", () => {
  describe("CheckConfigLoader adoption fields", () => {
    it("RF-1.H1: a downgraded severity without reason is a config error with its path", async () => {
      expect(await errorsOf(RULE("    severity: warn\n"))).toContain("rules[0].reason");
    });

    it("RF-1.E1: a blank reason does not count", async () => {
      expect(await errorsOf(RULE('    severity: info\n    reason: "   "\n'))).toContain("rules[0].reason");
    });

    it("RF-1.F1: an explicit blocker without reason is not a downgrade", async () => {
      const result = await load(RULE("    severity: blocker\n"));
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0].severity).toBe("blocker");
    });

    it("RF-2.H1: a reason with the default severity is a config error", async () => {
      expect(await errorsOf(RULE('    reason: "porque sí"\n'))).toContain("rules[0].reason");
    });

    it("RF-2.E1: until without reason is a config error", async () => {
      expect(await errorsOf(RULE("    until: 2026-12-31\n"))).toContain("rules[0].until");
    });

    it.each(["2026-13-40", "mañana", "2026-2-3"])("RF-2.F1: an invalid until %s is a config error", async value => {
      const text = await errorsOf(RULE(`    severity: warn\n    reason: "x"\n    until: "${value}"\n`));
      expect(text).toContain("rules[0].until");
    });

    it("RF-3.H1 (loader): a valid downgrade loads with reason and until", async () => {
      const result = await load(RULE('    severity: warn\n    reason: "migración"\n    until: 2026-12-31\n'));
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0]).toMatchObject({ severity: "warn", reason: "migración", until: "2026-12-31" });
    });

    it("RF-8.H1: an ignore without reason is a config error with its path", async () => {
      expect(await errorsOf(RULE('    ignore:\n      - files: ["src/legacy/**"]\n'))).toContain("rules[0].ignore[0].reason");
    });

    it("RF-8.E1: an empty files list and an unknown key are both reported", async () => {
      const text = await errorsOf(RULE('    ignore:\n      - files: []\n        reason: "x"\n        extra: 1\n'));
      expect(text).toContain("rules[0].ignore[0].files");
      expect(text).toContain("rules[0].ignore[0].extra");
    });

    it("RF-8.F1: an empty reason is a config error", async () => {
      expect(await errorsOf(RULE('    ignore:\n      - files: ["src/**"]\n        reason: ""\n'))).toContain("rules[0].ignore[0].reason");
    });

    it.each(["../x/**", "/abs/**"])("RF-8.S1: an ignore pattern %s leaving the repository is rejected", async value => {
      const text = await errorsOf(RULE(`    ignore:\n      - files: ["${value}"]\n        reason: "x"\n`));
      expect(text).toContain("rules[0].ignore[0].files[0]");
    });

    it("RF-8.H1 (valid): a valid ignore loads", async () => {
      const result = await load(RULE('    ignore:\n      - files: ["src/legacy/**"]\n        reason: "se elimina"\n'));
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0].ignore).toEqual([{ files: ["src/legacy/**"], reason: "se elimina" }]);
    });

    it("RF-17.F1: a config from before this change with severity warn and no reason is now exit-2 material", async () => {
      expect((await load(RULE("    severity: warn\n"))).config).toBeUndefined();
    });
  });
});
