import path from "node:path";
import type { CheckConfig, FileNamingRule, ImportBoundariesRule } from "../../domain/entities/CheckConfig.js";
import type { FileReader } from "../../domain/ports/FileReader.js";
import type { ImportParser } from "../../domain/ports/ImportParser.js";
import type { ModuleResolver } from "../../domain/ports/ModuleResolver.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { runCheck } from "./run-check.js";

const imp = (specifier: string, line = 1) => ({ specifier, line });
const text = (...imports: Array<{ specifier: string; line: number }>) => JSON.stringify(imports);

function setup(texts: Record<string, string>) {
  const files: RepositoryFiles = { root: async () => "/repo", list: async () => Object.keys(texts) };
  const reader: FileReader = {
    read: async (_root, file) => {
      if (!(file in texts) || texts[file] === "UNREADABLE") throw new Error("no se pudo leer el archivo");
      return texts[file];
    },
  };
  const parser: ImportParser = {
    parse: async (_file, source) => (source === "BROKEN" ? { error: "sintaxis inválida" } : { imports: JSON.parse(source) }),
  };
  const resolver: ModuleResolver = {
    resolve: async (_root, from, specifier) =>
      specifier.startsWith(".")
        ? { kind: "path", path: path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier)) }
        : { kind: "package", name: specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0] },
  };
  return { files, matcher: new PicomatchMatcher(), reader, parser, resolver };
}

const boundary = (over: Partial<ImportBoundariesRule> = {}): ImportBoundariesRule => ({
  id: "domain-pure",
  type: "import-boundaries",
  severity: "blocker",
  exclude: [],
  from: ["src/domain/**"],
  to: ["src/infrastructure/**"],
  except: [],
  ...over,
});
const config = (...rules: CheckConfig["rules"]): CheckConfig => ({ schema: 1, rules });
const run = (texts: Record<string, string>, ...rules: CheckConfig["rules"]) => runCheck(setup(texts), config(...rules), "/repo");

describe("002-check-structure-rules", () => {
  describe("002 import-boundaries", () => {
    it("RF-7.H1: a forbidden import is reported with its file and line", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("../infrastructure/db", 3)) }, boundary());
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0]).toMatchObject({ rule: "domain-pure", file: "src/domain/a.ts", line: 3 });
    });

    it("RF-7.E1: two forbidden imports of one target give two findings", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("../infrastructure/db", 1), imp("../infrastructure/db", 5)) }, boundary());
      expect(result.findings.map(f => f.line)).toEqual([1, 5]);
    });

    it("RF-7.F1: a file without imports gives no findings", async () => {
      expect((await run({ "src/domain/a.ts": text() }, boundary())).findings).toEqual([]);
    });

    it("RF-10.H1: a package named in `to` is reported", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("axios")) }, boundary({ to: ["axios"] }));
      expect(result.findings).toHaveLength(1);
    });

    it("RF-10.E1: a scoped package pattern matches a sub-path import", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("@scope/pkg/sub")) }, boundary({ to: ["@scope/*"] }));
      expect(result.findings).toHaveLength(1);
    });

    it("RF-10.F1: a package with a similar name is not matched", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("axios-mock")) }, boundary({ to: ["axios"] }));
      expect(result.findings).toEqual([]);
    });

    it("RF-11.H1: an excepted origin is not reported", async () => {
      const result = await run({ "src/domain/legacy/a.ts": text(imp("../../infrastructure/db")) }, boundary({ except: ["src/domain/legacy/**"] }));
      expect(result.findings).toEqual([]);
    });

    it("RF-11.E1: an excepted target is not reported", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("../infrastructure/db")) }, boundary({ except: ["src/infrastructure/**"] }));
      expect(result.findings).toEqual([]);
    });

    it("RF-12.H1: only analyzable extensions are read", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("../infrastructure/db")), "src/domain/b.css": "UNREADABLE" }, boundary({ from: ["src/**"] }));
      expect(result.findings.map(f => f.file)).toEqual(["src/domain/a.ts"]);
    });

    it("RF-12.E1: .mjs and .cjs files are analyzed", async () => {
      const source = text(imp("../infrastructure/db"));
      const result = await run({ "src/domain/x.mjs": source, "src/domain/y.cjs": source }, boundary());
      expect(result.findings.map(f => f.file)).toEqual(["src/domain/x.mjs", "src/domain/y.cjs"]);
    });

    it("RF-12.F1: `from` matching only non-code files passes without error", async () => {
      const result = await run({ "docs/readme.md": "UNREADABLE" }, boundary({ from: ["docs/**"] }));
      expect(result).toMatchObject({ findings: [], exitCode: 0 });
    });

    it("RF-13.H1: a broken file is a blocker parse-error and other rules still run", async () => {
      const naming: FileNamingRule = { id: "naming", type: "file-naming", severity: "warn", exclude: [], include: ["src/**"], patterns: ["*.hook.ts"] };
      const result = await run({ "src/domain/a.ts": "BROKEN" }, boundary(), naming);
      expect(result.findings.find(f => f.rule === "parse-error")).toMatchObject({ severity: "blocker", file: "src/domain/a.ts" });
      expect(result.findings.some(f => f.rule === "naming")).toBe(true);
      expect(result.exitCode).toBe(1);
    });

    it("RF-13.E1: two rules reading one broken file give a single parse-error", async () => {
      const result = await run({ "src/domain/a.ts": "BROKEN" }, boundary(), boundary({ id: "second" }));
      expect(result.findings.filter(f => f.rule === "parse-error")).toHaveLength(1);
    });

    it("RF-13.F1: an unreadable file is a parse-error that carries the reason", async () => {
      const result = await run({ "src/domain/a.ts": "UNREADABLE" }, boundary());
      const finding = result.findings.find(f => f.rule === "parse-error");
      expect(finding?.message).toContain("no se pudo leer");
      expect(result.exitCode).toBe(1);
    });

    it("RF-15.H1: a warn import-boundaries finding keeps exit 0", async () => {
      const result = await run({ "src/domain/a.ts": text(imp("../infrastructure/db")) }, boundary({ severity: "warn" }));
      expect(result.findings[0].severity).toBe("warn");
      expect(result.exitCode).toBe(0);
    });
  });
});
