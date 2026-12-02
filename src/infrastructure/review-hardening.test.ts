import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ImportBoundariesRule } from "../domain/entities/CheckConfig.js";
import { runCheck } from "../application/queries/run-check.js";
import { PicomatchMatcher } from "./check/PicomatchMatcher.js";
import { TypeScriptImportParser } from "./check/TypeScriptImportParser.js";
import { TsconfigModuleResolver } from "./check/TsconfigModuleResolver.js";
import { ConfinedFileReader } from "./fs/ConfinedFileReader.js";
import { GitRepositoryFiles } from "./git/GitRepositoryFiles.js";

let root: string;
const write = (rel: string, text: string) => {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const resolver = () => new TsconfigModuleResolver(new ConfinedFileReader());
const files = (...list: string[]) => new Set(list);

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-amend-")));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("002-check-structure-rules", () => {
  describe("AMEND-002-A review hardening", () => {
    it("RF-9.E1 (several targets): an alias tries every paths target against the files", async () => {
      write("tsconfig.json", JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*", "generated/*"] } } }));
      const result = await resolver().resolve(root, "src/a.ts", "@/api", files("tsconfig.json", "generated/api.ts"));
      expect(result).toEqual({ kind: "path", path: "generated/api.ts" });
    });

    it("RF-9.E1 (extends array): paths inherited through an extends array are used", async () => {
      write("tsconfig.json", JSON.stringify({ extends: ["./base.json", "./paths.json"] }));
      write("base.json", JSON.stringify({ compilerOptions: { baseUrl: "." } }));
      write("paths.json", JSON.stringify({ compilerOptions: { paths: { "@/*": ["src/*"] } } }));
      const result = await resolver().resolve(
        root,
        "src/a.ts",
        "@/db",
        files("tsconfig.json", "base.json", "paths.json", "src/db.ts")
      );
      expect(result).toEqual({ kind: "path", path: "src/db.ts" });
    });

    it("INV-5 (extends missing): an extends that is not in the repository is an error, not a silent package", async () => {
      write("tsconfig.json", JSON.stringify({ extends: "./nope.json" }));
      await expect(resolver().resolve(root, "src/a.ts", "@/x", files("tsconfig.json"))).rejects.toThrow(/no está en el repositorio/);
    });

    it("INV-5 (invalid tsconfig): an unreadable tsconfig is an error, not a silent package", async () => {
      write("tsconfig.json", "{ nope");
      await expect(resolver().resolve(root, "src/a.ts", "@/x", files("tsconfig.json"))).rejects.toThrow(/No se pudo leer tsconfig.json/);
    });

    it("INV-5 (extends depth): an extends chain beyond five levels is an error", async () => {
      for (let i = 0; i <= 6; i++) write(`c${i}.json`, JSON.stringify(i < 6 ? { extends: `./c${i + 1}.json` } : {}));
      write("tsconfig.json", JSON.stringify({ extends: "./c0.json" }));
      const all = files("tsconfig.json", ...Array.from({ length: 7 }, (_, i) => `c${i}.json`));
      await expect(resolver().resolve(root, "src/a.ts", "@/x", all)).rejects.toThrow(/niveles/);
    });

    it("RF-9.H1 (trailing slash): a relative import with a trailing slash resolves to the index file", async () => {
      const result = await resolver().resolve(root, "src/a.ts", "./utils/", files("src/utils/index.ts"));
      expect(result).toEqual({ kind: "path", path: "src/utils/index.ts" });
    });

    it("RF-9.H1 (dot-dot name): a folder whose name starts with two dots is inside the repository", async () => {
      const result = await resolver().resolve(root, "src/a.ts", "./..hidden/x", files("src/..hidden/x.ts"));
      expect(result).toEqual({ kind: "path", path: "src/..hidden/x.ts" });
    });

    it("RF-9.E1 (effective baseUrl): inherited paths use the baseUrl of the child config", async () => {
      write("base.json", JSON.stringify({ compilerOptions: { paths: { "@/*": ["*"] } } }));
      write("tsconfig.json", JSON.stringify({ extends: "./base.json", compilerOptions: { baseUrl: "src" } }));
      const result = await resolver().resolve(root, "src/a.ts", "@/x", files("tsconfig.json", "base.json", "src/x.ts"));
      expect(result).toEqual({ kind: "path", path: "src/x.ts" });
    });

    it("RF-8.E1 (type position): import() inside a type is counted", async () => {
      const result = await new TypeScriptImportParser().parse("x.ts", 'type T = import("../infrastructure/db").Db;');
      expect(result.imports).toEqual([{ specifier: "../infrastructure/db", line: 1 }]);
    });

    it("RF-11.H1 (not analyzed): an excepted origin with broken syntax raises no parse-error", async () => {
      const rule: ImportBoundariesRule = {
        id: "pure",
        type: "import-boundaries",
        severity: "blocker",
        exclude: [],
        from: ["src/domain/**"],
        to: ["src/infrastructure/**"],
        except: ["src/domain/legacy/**"],
      };
      const result = await runCheck(
        {
          files: { root: async () => "/repo", list: async () => ["src/domain/legacy/a.js"] },
          matcher: new PicomatchMatcher(),
          reader: { read: async () => "BROKEN" },
          parser: { parse: async () => ({ error: "sintaxis inválida" }) },
          resolver: { resolve: async () => ({ kind: "package", name: "x" }) },
        },
        { schema: 1, rules: [rule] },
        "/repo"
      );
      expect(result).toMatchObject({ findings: [], exitCode: 0 });
    });

    it("INV-5 (deleted file): a tracked file removed from the working tree is not listed", async () => {
      execFileSync("git", ["init", "-q"], { cwd: root });
      write("gone.ts", "x");
      write("kept.ts", "x");
      execFileSync("git", ["add", "."], { cwd: root });
      fs.rmSync(path.join(root, "gone.ts"));
      const list = await new GitRepositoryFiles().list(root);
      expect(list).toContain("kept.ts");
      expect(list).not.toContain("gone.ts");
    });
  });
});
