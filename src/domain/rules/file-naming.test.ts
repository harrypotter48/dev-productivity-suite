import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import type { FileNamingRule } from "../entities/CheckConfig.js";
import { evaluateFileNaming } from "./file-naming.js";

const matcher = new PicomatchMatcher();
const rule = (over: Partial<FileNamingRule> = {}): FileNamingRule => ({
  id: "hooks-naming",
  type: "file-naming",
  severity: "blocker",
  include: ["src/hooks/**"],
  exclude: [],
  patterns: ["*.hook.ts"],
  ...over,
});

describe("001-devbooster-check-core", () => {
  describe("file-naming", () => {
    it("RF-6.H1: reports a file under include whose name matches no pattern", () => {
      const findings = evaluateFileNaming(rule(), ["src/hooks/useX.ts", "src/hooks/a.hook.ts"], matcher);
      expect(findings).toHaveLength(1);
      expect(findings[0]).toMatchObject({ rule: "hooks-naming", severity: "blocker", file: "src/hooks/useX.ts", line: 1 });
      expect(findings[0].message).toContain("useX.ts");
    });

    it("RF-6.H2: the hint lists the accepted patterns in declared order", () => {
      const findings = evaluateFileNaming(rule({ patterns: ["*.hook.ts", "*.constant.ts"] }), ["src/hooks/x.ts"], matcher);
      expect(findings[0].hint).toContain("*.hook.ts, *.constant.ts");
    });

    it("RF-6.E1: one matching pattern is enough", () => {
      const findings = evaluateFileNaming(rule({ patterns: ["*.hook.ts", "*.constant.ts"] }), ["src/hooks/a.constant.ts"], matcher);
      expect(findings).toEqual([]);
    });

    it("RF-6.F1: a file outside include is neither evaluated nor reported", () => {
      expect(evaluateFileNaming(rule(), ["src/other/foo.ts"], matcher)).toEqual([]);
    });

    it("RF-7.H1: exclude skips matching files", () => {
      const findings = evaluateFileNaming(rule({ exclude: ["**/*.test.ts"] }), ["src/hooks/useX.test.ts"], matcher);
      expect(findings).toEqual([]);
    });

    it("RF-7.E1: exclude wins when a file matches include and exclude", () => {
      const findings = evaluateFileNaming(rule({ exclude: ["src/hooks/legacy/**"] }), ["src/hooks/legacy/x.ts"], matcher);
      expect(findings).toEqual([]);
    });
  });
});
