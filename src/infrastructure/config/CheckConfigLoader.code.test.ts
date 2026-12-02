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

const FORBID = `  - id: no-code
    type: forbidden-code
    include: ["src/**"]
    forbid:
      call: ["console.*", "eval"]
      export: ["star", "default"]
`;
const REQUIRE = `  - id: must
    type: required-code
    include: ["src/**"]
    require:
      directive: "use client"
      exports: UPPER_SNAKE
      import: ["@/lib/http"]
      call: ["registerPlugin"]
`;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-check-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("003-check-code-rules", () => {
  describe("CheckConfigLoader code rules", () => {
    it("RF-16.H1: the new rule types load with defaults", async () => {
      const result = await load(FORBID + REQUIRE);
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules.map(r => r.type)).toEqual(["forbidden-code", "required-code"]);
      expect(result.config?.rules[0]).toMatchObject({ severity: "blocker", exclude: [], forbid: { call: ["console.*", "eval"], export: ["star", "default"] } });
      expect(result.config?.rules[1]).toMatchObject({ require: { directive: "use client", exports: "UPPER_SNAKE" } });
    });

    it("RF-16.E1: several errors are listed together with their path", async () => {
      const text = await errorsOf(`  - id: a
    type: forbidden-code
    include: ["src/**"]
    forbid:
      export: ["named"]
  - id: b
    type: forbidden-code
    include: ["src/**"]
    forbid: {}
  - id: c
    type: required-code
    include: ["src/**"]
    require:
      exports: snake
`);
      expect(text).toContain("rules[0].forbid.export[0]");
      expect(text).toContain("rules[1].forbid");
      expect(text).toContain("rules[2].require.exports");
    });

    it("RF-16.F1: required-code without require is a config error with its path", async () => {
      expect(await errorsOf(`  - id: a
    type: required-code
    include: ["src/**"]
`)).toContain("rules[0].require");
    });

    it("RF-16.S1: include or names with .., absolute paths or control characters are rejected", async () => {
      const text = await errorsOf(`  - id: a
    type: forbidden-code
    include: ["../x/**"]
    forbid:
      call: ["/abs"]
`);
      expect(text).toContain("rules[0].include[0]");
      expect(text).toContain("rules[0].forbid.call[0]");
    });

    it("RF-16.E1 (unknown key): an unknown key inside forbid is rejected", async () => {
      expect(await errorsOf(FORBID.replace("      export:", "      extra: [\"x\"]\n      export:"))).toContain("rules[0].forbid.extra");
    });

    it("RF-16.E1 (empty list): an empty list inside require is rejected", async () => {
      expect(await errorsOf(REQUIRE.replace('import: ["@/lib/http"]', "import: []"))).toContain("rules[0].require.import");
    });

    it("RF-17.E1: a rule without severity defaults to blocker", async () => {
      expect((await load(REQUIRE)).config?.rules[0].severity).toBe("blocker");
    });

    it("RF-17.F1: an unknown severity is rejected with the valid values", async () => {
      const text = await errorsOf(REQUIRE.replace("    require:", "    severity: critical\n    require:"));
      expect(text).toContain("rules[0].severity");
      expect(text).toContain("blocker, warn, info");
    });
  });
});
