// 009-cdk-template: RF-1.H1, RF-1.F1, RF-2.H1, RF-3.F1, RF-4.H1 — rule type, config, preset and catalog.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FileReader } from "../../domain/ports/FileReader.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import type { CheckIO } from "../cli/commands/check/check.js";
import { executeExplain } from "../cli/commands/explain/explain.js";
import { executeList } from "../cli/commands/list/list.js";
import { loadCheckConfig } from "./CheckConfigLoader.js";
import { ConfigResolver } from "./ConfigResolver.js";

let root: string;
const load = async (body: string) => {
  fs.mkdirSync(path.join(root, ".devbooster"), { recursive: true });
  fs.writeFileSync(path.join(root, ".devbooster", "config.yaml"), `schema: 1\nrules:\n${body}`);
  return loadCheckConfig(root, root);
};
const errorsOf = async (body: string) => ((await load(body)).errors ?? []).join("\n");

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-cdk-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const io = () => {
  let out = "";
  let err = "";
  const handle: CheckIO = { stdout: t => (out += t), stderr: t => (err += t) };
  return { io: handle, out: () => out, err: () => err };
};

describe("009-cdk-template", () => {
  describe("CheckConfigLoader cdk-template", () => {
    it("RF-1.H1: the rule loads with its keys mapped to camelCase", async () => {
      const result = await load(`  - id: cdk-safety
    type: cdk-template
    synth: npx cdk synth --quiet --strict
    timeout: 90
    stack-warn: 300
    stack-block: 450
    allow:
      - action: "xray:PutTraceSegments"
        resource: "*"
        reason: X-Ray does not accept specific resources
`);
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0]).toMatchObject({
        type: "cdk-template",
        synth: "npx cdk synth --quiet --strict",
        timeout: 90,
        stackWarn: 300,
        stackBlock: 450,
        allow: [{ action: "xray:PutTraceSegments", resource: "*", reason: "X-Ray does not accept specific resources" }],
      });
    });

    it("RF-1.H1: the defaults are 180 seconds, 400, 480 and no exceptions", async () => {
      const result = await load("  - id: cdk-safety\n    type: cdk-template\n");
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0]).toMatchObject({ timeout: 180, stackWarn: 400, stackBlock: 480, allow: [] });
      expect((result.config?.rules[0] as { synth?: string }).synth).toBeUndefined();
    });

    it("RF-1.F1: an unknown key is a configuration error that names it", async () => {
      expect(await errorsOf("  - id: cdk-safety\n    type: cdk-template\n    bogus-key: 1\n")).toContain("bogus-key");
    });

    it("RF-3.F1: an allow entry without reason is an error naming the rule and the entry", async () => {
      const text = await errorsOf(`  - id: cdk-safety
    type: cdk-template
    allow:
      - action: "xray:PutTraceSegments"
        resource: "*"
`);
      expect(text).toContain("cdk-safety");
      expect(text).toMatch(/reason/);
      expect(text).toContain("xray:PutTraceSegments");
    });
  });

  describe("preset devbooster:cdk", () => {
    it("RF-2.H1: extends: devbooster:cdk brings the rule with 400 and 480", async () => {
      const files: Record<string, string> = {
        ".devbooster/config.yaml": `schema: 1
extends: devbooster:cdk
rules:
  - id: naming
    type: file-naming
    include: ["src/**"]
    patterns: ["*.ts"]
`,
      };
      const filesPort: RepositoryFiles = { root: async () => "/repo", list: async () => Object.keys(files) };
      const reader: FileReader = {
        read: async (_root, file) => {
          if (!(file in files)) throw new Error("no se pudo leer el archivo");
          return files[file];
        },
      };
      const result = await new ConfigResolver({ files: filesPort, reader, toolVersion: "1.4.0" }).resolve("/repo", "/repo");
      expect(result.errors).toBeUndefined();
      const cdk = result.scopes?.[0].rules.find(r => r.rule.id === "cdk-safety");
      expect(cdk?.rule).toMatchObject({ type: "cdk-template", stackWarn: 400, stackBlock: 480 });
    });
  });

  describe("catalog", () => {
    it("RF-4.H1: list rules shows cdk-template and explain shows its keys and an example", () => {
      const list = io();
      expect(executeList(["rules"], list.io)).toBe(0);
      expect(list.out()).toContain("cdk-template");
      const explain = io();
      expect(executeExplain("cdk-template", explain.io)).toBe(0);
      for (const key of ["synth", "timeout", "stack-warn", "stack-block", "allow"]) expect(explain.out()).toContain(key);
      expect(explain.out()).toContain("type: cdk-template");
    });
  });
});
