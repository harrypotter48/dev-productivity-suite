import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCheckConfig } from "./CheckConfigLoader.js";

const VALID = `schema: 1
rules:
  - id: hooks-naming
    type: file-naming
    include: ["src/hooks/**"]
    patterns: ["*.hook.ts"]
`;

let root: string;
const write = (rel: string, text: string) => {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const rules = (body: string) => `schema: 1\nrules:\n${body}`;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-check-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("001-devbooster-check-core", () => {
  describe("CheckConfigLoader", () => {
    it("RF-2.H1: a missing config names the expected file", async () => {
      const result = await loadCheckConfig(root, root);
      expect(result.errors?.[0]).toContain(path.join(".devbooster", "config.yaml"));
    });

    it("RF-2.E1: an empty .devbooster directory gives the same error", async () => {
      fs.mkdirSync(path.join(root, ".devbooster"));
      const result = await loadCheckConfig(root, root);
      expect(result.errors?.[0]).toContain(path.join(".devbooster", "config.yaml"));
    });

    it("RF-2.F1: a directory in place of the config is reported as unreadable", async () => {
      fs.mkdirSync(path.join(root, ".devbooster", "config.yaml"), { recursive: true });
      const result = await loadCheckConfig(root, root);
      expect(result.errors?.[0]).toMatch(/no es un archivo/);
    });

    it("RF-3.H1: --config replaces the root config", async () => {
      write(".devbooster/config.yaml", "schema: 99");
      write("other.yaml", VALID);
      const result = await loadCheckConfig(root, root, "other.yaml");
      expect(result.config?.rules).toHaveLength(1);
    });

    it("RF-3.E1: a relative --config resolves against the working directory", async () => {
      write("alt.yaml", VALID);
      fs.mkdirSync(path.join(root, "sub"));
      const result = await loadCheckConfig(root, path.join(root, "sub"), "../alt.yaml");
      expect(result.config?.rules).toHaveLength(1);
    });

    it("RF-3.F1: a missing --config file does not fall back to the root config", async () => {
      write(".devbooster/config.yaml", VALID);
      const result = await loadCheckConfig(root, root, "nope.yaml");
      expect(result.config).toBeUndefined();
      expect(result.errors?.[0]).toContain("nope.yaml");
    });

    it("RF-4.H1: a valid config loads with defaults applied", async () => {
      write(".devbooster/config.yaml", VALID);
      const result = await loadCheckConfig(root, root);
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules[0]).toMatchObject({ id: "hooks-naming", exclude: [], patterns: ["*.hook.ts"] });
    });

    it("RF-4.E1: several errors are listed together with their path", async () => {
      write(".devbooster/config.yaml", `schema: 2
rules:
  - id: a
    type: unknown-type
    include: ["x/**"]
    patterns: ["*.ts"]
  - type: file-naming
    include: ["x/**"]
    patterns: ["*.ts"]
`);
      const errors = (await loadCheckConfig(root, root)).errors ?? [];
      expect(errors.length).toBeGreaterThanOrEqual(3);
      expect(errors.join("\n")).toContain("schema");
      expect(errors.join("\n")).toContain("rules[0].type");
      expect(errors.join("\n")).toMatch(/rules\[1\].*id/);
    });

    it("RF-4.F1: broken YAML reports line and column", async () => {
      write(".devbooster/config.yaml", "schema: 1\nrules: [\n  - id: x\n");
      const errors = (await loadCheckConfig(root, root)).errors ?? [];
      expect(errors.join("\n")).toMatch(/l[ií]nea \d+, columna \d+/i);
    });

    it("RF-4.S1: an include that leaves the repository is rejected", async () => {
      write(".devbooster/config.yaml", rules(`  - id: x
    type: file-naming
    include: ["../outside/**"]
    patterns: ["*.ts"]
`));
      const errors = (await loadCheckConfig(root, root)).errors ?? [];
      expect(errors.join("\n")).toContain("rules[0].include[0]");
    });

    it("RF-7.F1: an invalid exclude pattern is reported with its path", async () => {
      write(".devbooster/config.yaml", rules(`  - id: x
    type: file-naming
    include: ["src/**"]
    exclude: [""]
    patterns: ["*.ts"]
`));
      const errors = (await loadCheckConfig(root, root)).errors ?? [];
      expect(errors.join("\n")).toContain("rules[0].exclude[0]");
    });

    it("RF-8.F1: a duplicate id names the id and both positions", async () => {
      const rule = `  - id: dup
    type: file-naming
    include: ["src/**"]
    patterns: ["*.ts"]
`;
      write(".devbooster/config.yaml", rules(rule + rule));
      const text = ((await loadCheckConfig(root, root)).errors ?? []).join("\n");
      expect(text).toContain("dup");
      expect(text).toContain("rules[0]");
      expect(text).toContain("rules[1]");
    });

    it("RF-9.E1: a rule without severity defaults to blocker", async () => {
      write(".devbooster/config.yaml", VALID);
      expect((await loadCheckConfig(root, root)).config?.rules[0].severity).toBe("blocker");
    });

    it("RF-9.F1: an unknown severity is rejected and the valid values are listed", async () => {
      write(".devbooster/config.yaml", rules(`  - id: x
    type: file-naming
    severity: critical
    include: ["src/**"]
    patterns: ["*.ts"]
`));
      const text = ((await loadCheckConfig(root, root)).errors ?? []).join("\n");
      expect(text).toContain("rules[0].severity");
      expect(text).toContain("blocker, warn, info");
    });

    it("D5 / AMEND-CHECK-NO-RULES: an empty rules list is valid", async () => {
      write(".devbooster/config.yaml", "schema: 1\nrules: []\n");
      expect(await loadCheckConfig(root, root)).toEqual({
        config: { schema: 1, rules: [] },
      });
    });
  });
});
