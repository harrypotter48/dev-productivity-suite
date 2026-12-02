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

const WS = `  - id: ws
    type: workspace-deps
    packageGroups: ["apps", "libs"]
`;
const ENV = (type: string, extra = "") => `  - id: ${type}
    type: ${type}
    manifest: config/variables.txt
    columns: [name, application, required, phase, secret, placeholders, service, aliases]
    sourceDirs: [src]
    environments:
      - name: qa
        compose: qa.yml
        example: .env.qa.example
        aliasesColumn: aliases
        services: { api: backend-qa }
${extra}`;
const MIRROR = "    mirror: { file: generated.ts, exportName: VARIABLES }\n";

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-check-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("004-check-integrated-rules", () => {
  describe("CheckConfigLoader integrated rules", () => {
    it("RF-17.H1: the five integrated rules load with defaults, also through YAML anchors", async () => {
      const body =
        WS +
        ENV("env-declared", MIRROR).replace("  - id: env-declared", "  - &env\n    id: env-declared") +
        "  - <<: *env\n    id: env-mirror\n    type: env-mirror\n  - <<: *env\n    id: env-delivery\n    type: env-delivery\n  - <<: *env\n    id: env-secrets\n    type: env-secrets\n";
      const result = await load(body);
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules.map(r => r.type)).toEqual(["workspace-deps", "env-declared", "env-mirror", "env-delivery", "env-secrets"]);
      expect(result.config?.rules[0]).toMatchObject({ internalPrefixes: [], sourceDirs: ["src", "app"] });
      expect(result.config?.rules[0]).toMatchObject({ excludeDirs: expect.arrayContaining(["node_modules", "dist"]) });
      expect(result.config?.rules[1]).toMatchObject({ delimiter: "|", readers: [], detectSecretLikeValues: true, placeholderPrefixes: ["CHANGE_THIS", "your-"] });
      expect(result.config?.rules[1]).toMatchObject({ excludeDirs: expect.arrayContaining(["fixtures", "e2e"]) });
      expect(result.config?.rules[2]).toMatchObject({ type: "env-mirror", mirror: { file: "generated.ts", exportName: "VARIABLES" } });
    });

    it("RF-17.E1: several errors in the integrated types are listed together with their path", async () => {
      const text = await errorsOf(`  - id: a
    type: workspace-deps
    packageGroups: []
  - id: b
    type: env-declared
    manifest: config/variables.txt
    columns: [name, application, required, phase, secret, placeholders, aliases]
    sourceDirs: [src]
    environments: [{ name: qa, compose: qa.yml, services: { api: backend-qa } }]
  - id: c
    type: env-secrets
    manifest: config/variables.txt
    columns: [name, application, required, phase, secret, placeholders, service, aliases]
    sourceDirs: [src]
    extra: true
    environments: [{ name: qa, compose: qa.yml, services: { api: backend-qa } }]
`);
      expect(text).toContain("rules[0].packageGroups");
      expect(text).toContain("rules[1].columns");
      expect(text).toContain("rules[2].extra");
    });

    it("RF-17.F1: duplicated columns, a missing column, an unknown aliasesColumn and repeated environments are errors", async () => {
      const text = await errorsOf(`  - id: a
    type: env-declared
    manifest: config/variables.txt
    columns: [name, name, required, phase, secret, placeholders, service]
    sourceDirs: [src]
    environments:
      - { name: qa, compose: qa.yml, aliasesColumn: absent, services: { api: backend-qa } }
      - { name: qa, compose: qa2.yml, services: { api: backend-qa } }
`);
      expect(text).toContain("rules[0].columns");
      expect(text).toContain("rules[0].environments[0].aliasesColumn");
      expect(text).toContain("rules[0].environments");
    });

    it.each(["/etc", "../outside", "x/../outside", "C:/outside", "x\\\\outside"])("RF-17.S1: an unsafe manifest path %s is rejected", async value => {
      const text = await errorsOf(ENV("env-declared").replace("config/variables.txt", `"${value}"`));
      expect(text).toContain("rules[0].manifest");
    });

    it("RF-17.S1 (groups): an unsafe packageGroups entry is rejected", async () => {
      expect(await errorsOf(WS.replace('"apps", "libs"', '"../outside"'))).toContain("rules[0].packageGroups[0]");
    });

    it("RF-11.H1: an env-mirror rule without mirror is a config error with its path", async () => {
      expect(await errorsOf(ENV("env-mirror"))).toContain("rules[0].mirror");
    });

    it("RF-18.E1 (loader): an integrated rule without severity defaults to blocker", async () => {
      expect((await load(WS)).config?.rules[0].severity).toBe("blocker");
    });

    it("RF-18.F1: an unknown severity on an integrated rule is rejected with the valid values", async () => {
      const text = await errorsOf(WS + "    severity: critical\n");
      expect(text).toContain("rules[0].severity");
      expect(text).toContain("blocker, warn, info");
    });
  });
});
