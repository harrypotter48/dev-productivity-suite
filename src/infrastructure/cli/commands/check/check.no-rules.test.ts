import { PicomatchMatcher } from "../../../check/PicomatchMatcher.js";
import {
  loadCheckConfig,
  validateConfigDocument,
} from "../../../config/CheckConfigLoader.js";
import { ConfigResolver } from "../../../config/ConfigResolver.js";
import { executeCheck, type CheckOptions } from "./check.js";

const configPath = ".devbooster/config.yaml";
const runOnly = "schema: 1\nrun:\n  test: [yarn, test]\n";
const preset = 'schema: 1\nrules:\n  - id: naming\n    type: file-naming\n    include: ["src/**"]\n    patterns: ["*.test.ts"]\n';

async function check(texts: Record<string, string>, options: CheckOptions = {}) {
  const files = {
    root: async () => "/repo",
    list: async () => Object.keys(texts),
  };
  const resolver = new ConfigResolver({
    files,
    reader: { read: async (_root, file) => texts[file] },
    toolVersion: "1.4.0",
  });
  let stdout = "";
  let stderr = "";
  const code = await executeCheck(
    options,
    "/repo",
    {
      files,
      matcher: new PicomatchMatcher(),
      loadConfig: loadCheckConfig,
      resolveConfig: (root, cwd, config) => resolver.resolve(root, cwd, config),
    },
    {
      stdout: text => { stdout += text; },
      stderr: text => { stderr += text; },
    }
  );
  return { code, stdout, stderr };
}

describe("AMEND-CHECK-NO-RULES", () => {
  it("accepts omitted rules in the direct validator", () => {
    expect(validateConfigDocument({
      schema: 1,
      run: { test: ["yarn", "test"] },
    })).toEqual({ config: { schema: 1, rules: [] } });
  });

  it("reports the absence of rules for a run-only config", async () => {
    expect(await check({ [configPath]: runOnly })).toEqual({
      code: 0,
      stdout: "Sin reglas configuradas.\nResumen: 0 blocker, 0 warn, 0 info\n",
      stderr: "",
    });
  });

  it("preserves the success JSON contract for an empty list", async () => {
    const result = await check(
      { [configPath]: "schema: 1\nrules: []\n" },
      { format: "json" }
    );
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toEqual({
      schema: 1,
      findings: [],
      summary: { blocker: 0, warn: 0, info: 0 },
    });
  });

  it("runs inherited rules when the project omits local rules", async () => {
    const result = await check({
      [configPath]: runOnly + "extends: ./preset.yaml\n",
      "preset.yaml": preset,
      "src/bad.ts": "",
    });
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("blocker  naming");
    expect(result.stdout).not.toContain("Sin reglas configuradas.");
    expect(result.stderr).toBe("");
  });

  it("reports the absence of rules in the selected package only", async () => {
    const result = await check({
      [configPath]: runOnly,
      ["packages/api/" + configPath]: preset,
      "packages/api/src/bad.ts": "",
      "packages/web/src/main.ts": "",
    }, { package: "packages/web" });
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Sin reglas configuradas.");
    expect(result.stderr).toBe("");
  });

  it("rejects malformed rules and still requires rules in presets", async () => {
    const invalidValues = ["null", "invalid", "{}"];
    for (const value of invalidValues) {
      const result = await check({ [configPath]: runOnly + "rules: " + value });
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("rules");
    }
    const result = await check({
      [configPath]: runOnly + "extends: ./preset.yaml\n",
      "preset.yaml": "schema: 1\nrules: []\n",
    });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("preset.yaml: rules");
  });
});
