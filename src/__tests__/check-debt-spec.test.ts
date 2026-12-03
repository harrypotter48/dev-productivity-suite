// 008-check-debt B3 — la spec de la capability `check` aclara la resolución de `extends` y el formato de errores (RF-7).
// Los IDs RF-n.Xk son los de specs/changes/008-check-debt/spec.md.
import { readFileSync } from "node:fs";
import path from "node:path";

const spec = readFileSync(path.join(process.cwd(), "specs/capabilities/check/spec.md"), "utf8");

describe("008-check-debt", () => {
  describe("capability check text", () => {
    it("RF-7.H1: extends resolves from the directory of the config and presets from their own directory", () => {
      expect(spec).toContain("desde el directorio del config");
      expect(spec).toContain("desde el directorio del preset");
    });

    it("RF-7.E1: the validation error format is documented", () => {
      expect(spec).toContain("archivo: regla id (capa).campo");
    });

    it("RF-7.F1: the old wording is gone", () => {
      expect(spec).not.toContain("desde el archivo que la declara");
    });
  });
});
