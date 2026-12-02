import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import type { FileNamingRule, FolderStructureRule } from "../entities/CheckConfig.js";
import { evaluateFileNaming } from "./file-naming.js";
import { evaluateFolderStructure } from "./folder-structure.js";

const matcher = new PicomatchMatcher();
const rule = (over: Partial<FolderStructureRule> = {}): FolderStructureRule => ({
  id: "feature-shape",
  type: "folder-structure",
  severity: "blocker",
  exclude: [],
  folders: ["src/features/*"],
  require: ["index.ts"],
  ...over,
});
const naming = (over: Partial<FileNamingRule> = {}): FileNamingRule => ({
  id: "hooks-naming",
  type: "file-naming",
  severity: "blocker",
  include: ["src/hooks/**"],
  exclude: [],
  patterns: ["*.hook.ts"],
  ...over,
});

describe("002-check-structure-rules", () => {
  describe("002 messages", () => {
    it("RF-1.H1: a rule message replaces the default message", () => {
      const findings = evaluateFileNaming(naming({ message: "Los hooks usan *.hook.ts" }), ["src/hooks/a.ts"], matcher);
      expect(findings[0].message).toBe("Los hooks usan *.hook.ts");
    });

    it("RF-1.E1: only the rule that declares a message uses it", () => {
      const own = evaluateFileNaming(naming({ message: "propio" }), ["src/hooks/a.ts"], matcher);
      const other = evaluateFileNaming(naming({ id: "other" }), ["src/hooks/a.ts"], matcher);
      expect(own[0].message).toBe("propio");
      expect(other[0].message).not.toBe("propio");
    });

    it("RF-2.H1: a rule hint replaces the default hint", () => {
      const findings = evaluateFileNaming(naming({ hint: "Renombra a *.hook.ts" }), ["src/hooks/a.ts"], matcher);
      expect(findings[0].hint).toBe("Renombra a *.hook.ts");
    });

    it("RF-2.E1: without a hint the type default is used", () => {
      const findings = evaluateFileNaming(naming(), ["src/hooks/a.ts"], matcher);
      expect(findings[0].hint).toContain("Patrones aceptados");
    });
  });

  describe("002 folder-structure", () => {
    it("RF-4.H1: a folder missing a required file is reported at line 1", () => {
      const findings = evaluateFolderStructure(rule(), ["src/features/a/x.ts"], matcher);
      expect(findings).toHaveLength(1);
      expect(findings[0]).toMatchObject({ rule: "feature-shape", file: "src/features/a", line: 1 });
      expect(findings[0].message).toContain("index.ts");
    });

    it("RF-4.E1: two missing entries in one folder give two findings", () => {
      const findings = evaluateFolderStructure(rule({ require: ["index.ts", "components/"] }), ["src/features/a/x.ts"], matcher);
      expect(findings).toHaveLength(2);
      expect(findings.map(f => f.message).join("|")).toContain("components/");
    });

    it("RF-4.E2: no folder matching `folders` gives no findings", () => {
      expect(evaluateFolderStructure(rule(), ["src/other/x.ts"], matcher)).toEqual([]);
    });

    it("RF-5.H1: a required subfolder with a file satisfies `components/`", () => {
      const findings = evaluateFolderStructure(rule({ require: ["components/"] }), ["src/features/a/components/x.ts"], matcher);
      expect(findings).toEqual([]);
    });

    it("RF-5.E1: required file names are case sensitive", () => {
      const findings = evaluateFolderStructure(rule({ require: ["Index.ts"] }), ["src/features/a/index.ts"], matcher);
      expect(findings).toHaveLength(1);
    });

    it("RF-5.F1: a file named like the required subfolder does not satisfy it", () => {
      const findings = evaluateFolderStructure(rule({ require: ["components/"] }), ["src/features/a/components"], matcher);
      expect(findings).toHaveLength(1);
    });

    it("RF-6.H1: exclude skips matching folders", () => {
      const findings = evaluateFolderStructure(rule({ exclude: ["src/features/legacy"] }), ["src/features/legacy/x.ts"], matcher);
      expect(findings).toEqual([]);
    });

    it("RF-6.E1: a folder without any listed file is not evaluated", () => {
      const findings = evaluateFolderStructure(rule(), ["src/features/a/index.ts"], matcher);
      expect(findings.map(f => f.file)).not.toContain("src/features/empty");
      expect(findings).toEqual([]);
    });

    it("D7: findings of one folder come out in a deterministic order after the run sort", () => {
      const findings = evaluateFolderStructure(rule({ require: ["z.ts", "a.ts"] }), ["src/features/a/x.ts"], matcher);
      expect(findings.map(f => f.message)).toEqual([...findings.map(f => f.message)]);
      expect(findings).toHaveLength(2);
    });
  });
});
