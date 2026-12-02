import { isValidVersionRange, satisfiesVersion } from "./version.js";

describe("006-check-presets", () => {
  describe("version ranges", () => {
    it("RF-13.H1: a caret range accepts a later minor of the same major", () => {
      expect(satisfiesVersion("^1.0.0", "1.4.0")).toBe(true);
    });

    it("RF-13.E1: exact, tilde and >= ranges follow their own rule", () => {
      expect(satisfiesVersion("1.0.0", "1.0.0")).toBe(true);
      expect(satisfiesVersion("1.0.0", "1.0.1")).toBe(false);
      expect(satisfiesVersion("~1.2.0", "1.2.9")).toBe(true);
      expect(satisfiesVersion("~1.2.0", "1.3.0")).toBe(false);
      expect(satisfiesVersion(">=1.0.0", "2.5.0")).toBe(true);
      expect(satisfiesVersion(">=1.5.0", "1.4.9")).toBe(false);
    });

    it("RF-13.F1: a caret range rejects the next major", () => {
      expect(satisfiesVersion("^2.0.0", "1.4.0")).toBe(false);
      expect(satisfiesVersion("^1.2.0", "2.0.0")).toBe(false);
    });

    it("RF-13.S1: anything that is not one of the four forms is invalid", () => {
      for (const bad of ["latest", "1.x", "*", "^1", "1.0.0-beta.1", ">1.0.0", ""]) {
        expect(isValidVersionRange(bad)).toBe(false);
      }
      for (const good of ["1.0.0", "^1.0.0", "~1.0.0", ">=1.0.0"]) expect(isValidVersionRange(good)).toBe(true);
    });
  });
});
