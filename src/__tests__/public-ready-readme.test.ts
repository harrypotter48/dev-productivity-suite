// 007-public-ready B1 — README en inglés y metadatos públicos de package.json (RF-1, RF-2, RF-3, RF-7).
// Lee archivos del repositorio; no ejecuta nada ni usa la red. Los IDs RF-n.Xk son los de specs/changes/007-public-ready/spec.md.
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel: string): string => readFileSync(path.join(root, rel), "utf8");
const readme = read("README.md");
const pkg = JSON.parse(read("package.json")) as Record<string, any>;
const sections = (text: string): { title: string; body: string }[] => {
  const parts = text.split(/^## /m).slice(1);
  return parts.map((part) => ({ title: part.split("\n")[0] ?? "", body: part.split("\n").slice(1).join("\n") }));
};
const byTitle = (re: RegExp) => sections(readme).find((s) => re.test(s.title));
const REPO = "https://github.com/harrypotter48/dev-productivity-suite";

describe("007-public-ready", () => {
  describe("README", () => {
    it("RF-1.H1: las secciones aparecen en orden: qué es, instalación, check, generador, desarrollo, contribuir y licencia", () => {
      const titles = sections(readme).map((s) => s.title);
      const order = [/what is devbooster/i, /install/i, /devbooster check/i, /project generator/i, /development/i, /contribut/i, /license/i];
      let from = 0;
      for (const re of order) {
        const at = titles.findIndex((t, i) => i >= from && re.test(t));
        expect({ re: String(re), at: at >= 0 }).toEqual({ re: String(re), at: true });
        from = at + 1;
      }
    });

    it("RF-1.E1: la sección de check nombra el config, los tipos de regla, extends, --base, el formato JSON y los códigos de salida", () => {
      const body = byTitle(/devbooster check/i)?.body ?? "";
      for (const needle of [".devbooster/config.yaml", "file-naming", "folder-structure", "import-boundaries", "extends", "--base", "--format json", "severity", "reason"]) {
        expect({ needle, found: body.includes(needle) }).toEqual({ needle, found: true });
      }
      for (const code of ["0", "1", "2"]) expect(body).toMatch(new RegExp(`\\|\\s*${code}\\s*\\|`));
    });

    it("RF-1.F1: no queda texto en español, acentos ni emojis de la versión anterior", () => {
      expect(readme.length).toBeGreaterThan(500);
      expect(readme).not.toMatch(/Propósito|Características|Instalación|Plantillas|Contribución|Licencia|Ejemplo de Configuración|Tecnologías/);
      expect(readme).not.toMatch(/[áéíóúñ¿¡]/i);
      expect(readme).not.toMatch(/\p{Extended_Pictographic}/u);
    });
  });

  describe("instalación", () => {
    it("RF-2.H1: muestra la instalación con rigorkit y desde el código fuente", () => {
      for (const needle of ["rigorkit install --with-devbooster", "rigorkit update --with-devbooster", `git clone ${REPO}.git`, "yarn install --immutable", "yarn build"]) {
        expect({ needle, found: readme.includes(needle) }).toEqual({ needle, found: true });
      }
    });

    it("RF-2.E1: aparece la URL del repositorio público", () => {
      expect(readme).toContain(REPO);
    });

    it("RF-2.F1: no quedan marcadores sin completar", () => {
      expect(readme).not.toMatch(/<repository-url>|<your[^>]*>|<todo>|<url>/i);
    });
  });

  describe("contribuir", () => {
    const body = (): string => byTitle(/contribut/i)?.body ?? "";

    it("RF-3.H1: explica fix, feat y ! con su efecto en la versión", () => {
      expect(body()).toMatch(/`fix`[^\n]*patch/i);
      expect(body()).toMatch(/`feat`[^\n]*minor/i);
      expect(body()).toMatch(/(`!`|BREAKING CHANGE)[^\n]*major/i);
    });

    it("RF-3.E1: dice que docs, test, chore y refactor no suben la versión", () => {
      expect(body()).toMatch(/`docs`[^\n]*`test`[^\n]*`chore`[^\n]*`refactor`[^\n]*(do not|don't|no)[^\n]*version/i);
    });

    it("RF-3.F1: dice que el PR de release lo mergea el dueño", () => {
      expect(body()).toMatch(/release (pull request|PR)/i);
      expect(body()).toMatch(/maintainer[^\n]*merge|merge[^\n]*maintainer/i);
    });
  });

  describe("package.json", () => {
    it("RF-7.H1: repository apunta al repositorio público", () => {
      expect(String(pkg.repository?.url ?? "")).toMatch(/harrypotter48\/dev-productivity-suite(\.git)?$/);
    });

    it("RF-7.E1: homepage y bugs apuntan al mismo repositorio", () => {
      expect(String(pkg.homepage ?? "")).toContain("harrypotter48/dev-productivity-suite");
      expect(String(pkg.bugs?.url ?? "")).toContain("harrypotter48/dev-productivity-suite");
    });

    // AMEND-007-A: release-please sube la versión en cada release; el test ya no la fija.
    it("RF-7.F1: la versión es semver y el bin y los scripts no cambian", () => {
      expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(pkg.bin).toBe("./dist/main.js");
      expect(pkg.scripts.build).toBe("tsc");
      expect(pkg.scripts.test).toBe('NODE_OPTIONS="--experimental-vm-modules" jest');
      expect(pkg.packageManager).toBe("yarn@4.9.2");
    });
  });
});
