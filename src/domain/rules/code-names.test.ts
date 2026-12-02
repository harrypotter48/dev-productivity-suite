import { exportMatches, nameMatches } from "./code-names.js";

describe("003-check-code-rules", () => {
  describe("code names", () => {
    it("RF-4.H1 (names): * covers exactly one segment", () => {
      expect(nameMatches("process.env.*", "process.env.KEY")).toBe(true);
      expect(nameMatches("console.*", "console.log")).toBe(true);
    });

    it("RF-4.E1 (names): a segment pattern does not cover deeper chains or other bases", () => {
      expect(nameMatches("console.*", "console.log.bind")).toBe(false);
      expect(nameMatches("console.*", "myconsole.log")).toBe(false);
      expect(nameMatches("eval", "eval")).toBe(true);
    });

    it("RF-10.H1 (conventions): UPPER_SNAKE, camelCase and PascalCase", () => {
      expect(exportMatches("UPPER_SNAKE", "MAX_SIZE")).toBe(true);
      expect(exportMatches("UPPER_SNAKE", "maxSize")).toBe(false);
      expect(exportMatches("camelCase", "maxSize")).toBe(true);
      expect(exportMatches("camelCase", "Max_size")).toBe(false);
      expect(exportMatches("PascalCase", "MaxSize")).toBe(true);
      expect(exportMatches("PascalCase", "maxSize")).toBe(false);
    });

    it("RF-10.E1 (glob): a glob with wildcards matches the exported name", () => {
      expect(exportMatches("use*", "useAuth")).toBe(true);
      expect(exportMatches("use*", "auth")).toBe(false);
    });
  });
});
