import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConfinedFileReader } from "../fs/ConfinedFileReader.js";
import { TsconfigModuleResolver } from "./TsconfigModuleResolver.js";

let root: string;
const write = (rel: string, text: string) => {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const resolver = () => new TsconfigModuleResolver(new ConfinedFileReader());
const files = (...list: string[]) => new Set(list);

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-res-")));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("002-check-structure-rules", () => {
  describe("002 TsconfigModuleResolver", () => {
    it("RF-9.H1: a relative import resolves to the repository file", async () => {
      const result = await resolver().resolve(root, "src/domain/a.ts", "../infrastructure/db", files("src/infrastructure/db.ts"));
      expect(result).toEqual({ kind: "path", path: "src/infrastructure/db.ts" });
    });

    it("RF-9.E1: an alias resolves through baseUrl and paths of the nearest tsconfig", async () => {
      write("tsconfig.json", JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } } }));
      const result = await resolver().resolve(root, "src/domain/a.ts", "@/infrastructure/db", files("tsconfig.json", "src/infrastructure/db.ts"));
      expect(result).toEqual({ kind: "path", path: "src/infrastructure/db.ts" });
    });

    it("RF-9.F1: an alias no paths entry resolves is treated as a package", async () => {
      write("tsconfig.json", JSON.stringify({ compilerOptions: { paths: { "@/*": ["src/*"] } } }));
      const result = await resolver().resolve(root, "src/a.ts", "~/lib/y", files("tsconfig.json"));
      expect(result).toEqual({ kind: "package", name: "~" });
    });

    it("RF-9.S1: paths pointing outside the repository are not followed", async () => {
      write("tsconfig.json", JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["../../otro/*"] } } }));
      const result = await resolver().resolve(root, "src/a.ts", "@/x", files("tsconfig.json"));
      expect(result.kind).toBe("package");
    });

    it("D1: paths inherited through a relative extends are used", async () => {
      write("tsconfig.base.json", '{ // comment\n "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } } }');
      write("src/tsconfig.json", JSON.stringify({ extends: "../tsconfig.base.json" }));
      const result = await resolver().resolve(
        root,
        "src/domain/a.ts",
        "@/infrastructure/db",
        files("tsconfig.base.json", "src/tsconfig.json", "src/infrastructure/db.ts")
      );
      expect(result).toEqual({ kind: "path", path: "src/infrastructure/db.ts" });
    });

    it("D1: a .js specifier resolves to the TypeScript source", async () => {
      const result = await resolver().resolve(root, "src/a.ts", "./x.js", files("src/x.ts"));
      expect(result).toEqual({ kind: "path", path: "src/x.ts" });
    });

    it("RF-9.E1 (package names): scoped and sub-path packages keep the package name", async () => {
      const r = resolver();
      expect(await r.resolve(root, "src/a.ts", "@scope/pkg/sub", files())).toEqual({ kind: "package", name: "@scope/pkg" });
      expect(await r.resolve(root, "src/a.ts", "lodash/fp", files())).toEqual({ kind: "package", name: "lodash" });
    });
  });
});
