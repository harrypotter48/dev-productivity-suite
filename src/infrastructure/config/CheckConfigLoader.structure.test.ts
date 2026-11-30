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

const FOLDER = `  - id: shape
    type: folder-structure
    folders: ["src/features/*"]
    require: ["index.ts", "components/"]
`;
const IMPORTS = `  - id: pure
    type: import-boundaries
    from: ["src/domain/**"]
    to: ["src/infrastructure/**", "axios"]
`;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-check-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("002-check-structure-rules", () => {
  describe("002 CheckConfigLoader", () => {
    it("RF-14.H1: the new rule types load with their fields and defaults", async () => {
      const result = await load(FOLDER + IMPORTS);
      expect(result.errors).toBeUndefined();
      expect(result.config?.rules.map(r => r.type)).toEqual(["folder-structure", "import-boundaries"]);
      expect(result.config?.rules[1]).toMatchObject({ except: [], exclude: [], severity: "blocker" });
    });

    it("RF-14.E1: several errors in the new types are listed together with their path", async () => {
      const text = await errorsOf(`  - id: a
    type: folder-structure
    folders: []
    require: ["index.ts"]
  - id: b
    type: import-boundaries
    from: ["src/**"]
    extra: true
`);
      expect(text).toContain("rules[0].folders");
      expect(text).toContain("rules[1].to");
      expect(text).toContain("rules[1].extra");
    });

    it("RF-14.F1: a require entry with an interior slash is rejected", async () => {
      expect(await errorsOf(`  - id: a
    type: folder-structure
    folders: ["src/*"]
    require: ["a/b.ts"]
`)).toContain("rules[0].require[0]");
    });

    it("RF-14.S1: from, folders and to with `..` or absolute paths are rejected", async () => {
      const text = await errorsOf(`  - id: a
    type: folder-structure
    folders: ["/abs/**"]
    require: ["index.ts"]
  - id: b
    type: import-boundaries
    from: ["../x/**"]
    to: ["axios"]
`);
      expect(text).toContain("rules[0].folders[0]");
      expect(text).toContain("rules[1].from[0]");
    });

    it("RF-1.F1: an empty message is a config error with its path", async () => {
      expect(await errorsOf(FOLDER.replace("    require", '    message: ""\n    require'))).toContain("rules[0].message");
    });

    it("RF-2.F1: a hint that is not text is a config error with its path", async () => {
      expect(await errorsOf(FOLDER.replace("    require", "    hint: 5\n    require"))).toContain("rules[0].hint");
    });

    it("RF-3.F1: an empty adr is a config error with its path", async () => {
      expect(await errorsOf(FOLDER.replace("    require", '    adr: ""\n    require'))).toContain("rules[0].adr");
    });

    it("RF-15.E1: a folder-structure rule without severity defaults to blocker", async () => {
      expect((await load(FOLDER)).config?.rules[0].severity).toBe("blocker");
    });

    it("RF-15.F1: an unknown severity on a new type is rejected with the valid values", async () => {
      const text = await errorsOf(FOLDER.replace("    require", "    severity: critical\n    require"));
      expect(text).toContain("rules[0].severity");
      expect(text).toContain("blocker, warn, info");
    });

    it("RF-11.F1: an invalid except pattern is rejected with its path", async () => {
      expect(await errorsOf(IMPORTS + '    except: ["/abs"]\n')).toContain("rules[0].except[0]");
    });
  });
});
