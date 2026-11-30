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
const RULE = (extra = "", type = "file-naming", fields = 'include: ["src/**"]\n    patterns: ["*.ts"]') => `  - id: a
    type: ${type}
    ${fields}
${extra}`;
const CASE = '    tests:\n      - name: "caso"\n        files: { "src/a.ts": "export {};" }\n        expect: []\n';

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-presets-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("006-check-presets", () => {
  describe("CheckConfigLoader presets fields", () => {
    it("RF-5.F1 (loader): severity off without a reason is a config error with its path", async () => {
      expect(await errorsOf(RULE("    severity: off\n"))).toContain("rules[0].reason");
    });

    it("RF-5.H1 (loader): severity off with a reason loads as a disabled rule", async () => {
      const result = await load(RULE('    severity: off\n    reason: "se elimina"\n'));
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0]).toMatchObject({ off: true, reason: "se elimina" });
    });

    it("RF-17.H1: a rule with a valid test case loads and keeps its tests", async () => {
      const result = await load(RULE(CASE));
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0].tests).toEqual([{ name: "caso", files: { "src/a.ts": "export {};" }, expect: [] }]);
    });

    it("RF-17.E1: tests are accepted in rules of different types", async () => {
      const body =
        RULE(CASE) +
        RULE(CASE, "forbidden-code", 'include: ["src/**"]\n    forbid: { call: ["eval"] }').replace("id: a", "id: b") +
        RULE(CASE, "folder-structure", 'folders: ["src/*"]\n    require: ["index.ts"]').replace("id: a", "id: c");
      expect((await load(body)).errors).toBeUndefined();
    });

    it("RF-17.F1: a case without a name or with an unknown key is an error with its path", async () => {
      const noName = await errorsOf(RULE('    tests:\n      - files: { "src/a.ts": "x" }\n        expect: []\n'));
      expect(noName).toContain("rules[0].tests[0]");
      const extra = await errorsOf(RULE('    tests:\n      - name: x\n        files: {}\n        expect: []\n        extra: 1\n'));
      expect(extra).toContain("rules[0].tests[0].extra");
    });

    it.each(["../x.ts", "/abs/x.ts"])("RF-17.S1: a virtual file path %s leaving the repository is rejected", async value => {
      const text = await errorsOf(RULE(`    tests:\n      - name: x\n        files: { "${value}": "x" }\n        expect: []\n`));
      expect(text).toContain("rules[0].tests[0].files");
    });

    it("RF-19.E1: the single-config loader output is unchanged when none of the new keys are used", async () => {
      const result = await load(RULE());
      expect(result.config?.rules[0]).not.toHaveProperty("off");
      expect(result.config?.rules[0]).not.toHaveProperty("tests");
    });

    it("RF-19.F1: a downgrade without a reason is still an exit-2 config error", async () => {
      expect(await errorsOf(RULE("    severity: warn\n"))).toContain("rules[0].reason");
    });
  });
});
