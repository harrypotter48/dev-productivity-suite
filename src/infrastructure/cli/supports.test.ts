import { isSupportsRequest } from "./supports.js";

describe("001-devbooster-check-core", () => {
  describe("supports", () => {
    it("RF-17.H1: `supports check` is answered", () => {
      expect(isSupportsRequest("check", [])).toBe(true);
    });

    it("RF-17.E1: an extra argument is not answered", () => {
      expect(isSupportsRequest("check", ["extra"])).toBe(false);
    });

    it("RF-17.F1: an unknown name is not answered", () => {
      expect(isSupportsRequest("unknown", [])).toBe(false);
    });

    it("D4: the existing helpers are still answered", () => {
      expect(isSupportsRequest("git-compact", [])).toBe(true);
      expect(isSupportsRequest("code-context", [])).toBe(true);
    });
  });
});
