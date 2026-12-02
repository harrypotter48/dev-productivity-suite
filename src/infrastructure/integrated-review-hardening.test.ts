import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCheck } from "../application/queries/run-check.js";
import type { EnvDeclaredRule } from "../domain/entities/CheckConfig.js";
import { exampleValues } from "../domain/rules/env/example.js";
import { PicomatchMatcher } from "./check/PicomatchMatcher.js";
import { TypeScriptCodeAnalyzer } from "./check/TypeScriptCodeAnalyzer.js";
import { YamlComposeParser } from "./check/YamlComposeParser.js";
import { loadCheckConfig } from "./config/CheckConfigLoader.js";

let root: string;
const errorsOf = async (body: string) => {
  fs.mkdirSync(path.join(root, ".devbooster"), { recursive: true });
  fs.writeFileSync(path.join(root, ".devbooster", "config.yaml"), `schema: 1\nrules:\n${body}`);
  return ((await loadCheckConfig(root, root)).errors ?? []).join("\n");
};
const WS = (groups: string, dirs = '["src"]') => `  - id: w
    type: workspace-deps
    packageGroups: [${groups}]
    sourceDirs: ${dirs}
`;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-integrated-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("004-check-integrated-rules", () => {
  describe("AMEND-004-A integrated review hardening", () => {
    it.each(["./src", "src/", ".", "a//b"])("RF-17.S1 (not normalized): sourceDirs %s is rejected with its path", async value => {
      expect(await errorsOf(WS('"apps"', `["${value}"]`))).toContain("rules[0].sourceDirs[0]");
    });

    it("RF-17.S1 (group): a packageGroups entry with a trailing slash is rejected", async () => {
      expect(await errorsOf(WS('"apps/"'))).toContain("rules[0].packageGroups[0]");
    });

    it("RF-9.S1 (service): a service value that is not an identifier is a manifest problem and never reaches the output", async () => {
      const files: Record<string, string> = {
        "config/variables.txt": "C_VAR|api|all|runtime|yes|x|SECRETVAL|-\n",
        "src/a.ts": "export {};",
      };
      const rule: EnvDeclaredRule = {
        id: "env-declared",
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
      };
      const result = await runCheck(
        {
          files: { root: async () => "/repo", list: async () => Object.keys(files) },
          matcher: new PicomatchMatcher(),
          reader: { read: async (_root: string, file: string) => files[file] },
          analyzer: new TypeScriptCodeAnalyzer(),
        },
        { schema: 1, rules: [rule] },
        "/repo"
      );
      expect(result.findings.some(f => f.file === "config/variables.txt" && f.line === 1)).toBe(true);
      expect(JSON.stringify(result.findings)).not.toContain("SECRETVAL");
    });

    it("RF-15.S1 (linear): a hostile example line of spaces is parsed in linear time", () => {
      const started = Date.now();
      const values = exampleValues(`A=x${" ".repeat(300000)}y\n`);
      expect(Date.now() - started).toBeLessThan(1500);
      expect(values.get("A")?.line).toBe(1);
    });

    it("RF-15.E1 (comments): an inline comment is removed and a quoted value keeps its hash", () => {
      const values = exampleValues('A=value # comment\nB="x # y"\n');
      expect(values.get("A")?.value).toBe("value");
      expect(values.get("B")?.value).toBe("x # y");
    });

    it("RF-14.S1 (warning): a Compose warning is a generic failure and writes nothing to stderr", () => {
      const original = process.emitWarning;
      const warnings: unknown[] = [];
      process.emitWarning = ((warning: unknown) => void warnings.push(warning)) as typeof process.emitWarning;
      try {
        expect(() => new YamlComposeParser().parse("services:\n  b:\n    environment: !secretish {A: 1}\n")).toThrow(/Compose/);
      } finally {
        process.emitWarning = original;
      }
      expect(warnings).toEqual([]);
    });
  });
});
