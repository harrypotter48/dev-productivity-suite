// 007-public-ready B4 — escáner de secretos y de rutas de usuario sobre los archivos versionados y el historial (RF-8).
// El escáner es de este archivo: lee con git, no usa la red y no ejecuta código del repositorio.
// Los IDs RF-n.Xk son los de specs/changes/007-public-ready/spec.md.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const root = process.cwd();
// Archivos de esta propia historia: contienen los patrones como texto.
const EXCLUDE = [":!specs/changes/007-public-ready", ":!src/__tests__/public-ready-secrets.test.ts", ":!specs/archive/007-public-ready", ":!yarn.lock"];
const SECRET_PATTERNS = [
  "AKIA[0-9A-Z]{16}",
  "gh[pousr]_[A-Za-z0-9]{36}",
  "github_pat_[A-Za-z0-9_]{20,}",
  "sk-[A-Za-z0-9]{32,}",
  "xox[baprs]-[A-Za-z0-9-]{10,}",
  "-----BEGIN [A-Z ]*PRIVATE KEY-----",
  // Una asignación a un nombre sensible con un valor largo que contiene un dígito; un valor solo de letras es un texto de ejemplo.
  "(api[_-]?key|secret|token|passw(or)?d)[\"']?\\s*[:=]\\s*[\"'][A-Za-z/+_.-]*[0-9][A-Za-z0-9/+_.-]{12,}[\"']",
];
const USER_PATHS = "(/Users/[A-Za-z0-9._-]+|/home/[A-Za-z0-9._-]+)";
const git = (cwd: string, args: string[]) => spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });

type Scan = { status: "clean" | "found" | "not-run"; hits: string[] };
// Archivos versionados: git grep sobre el árbol de trabajo versionado.
const scanFiles = (cwd: string, pattern: string): Scan => {
  const r = git(cwd, ["grep", "-I", "-n", "-E", "-e", pattern, "--", ".", ...EXCLUDE]);
  if (r.status === 128 || r.error) return { status: "not-run", hits: [] };
  const hits = (r.stdout ?? "").split("\n").filter(Boolean);
  return { status: hits.length ? "found" : "clean", hits };
};
// Historial: las líneas añadidas de todos los commits.
const scanHistory = (cwd: string, pattern: string): Scan => {
  const probe = git(cwd, ["rev-parse", "--is-inside-work-tree"]);
  if (probe.status !== 0) return { status: "not-run", hits: [] };
  const log = git(cwd, ["log", "--all", "-p", "--no-color", "--format=commit %h", "--", ".", ...EXCLUDE]);
  if (log.status !== 0) return { status: "not-run", hits: [] };
  const re = new RegExp(pattern);
  const hits = (log.stdout ?? "").split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++") && re.test(l));
  return { status: hits.length ? "found" : "clean", hits: hits.map((l) => l.slice(0, 80)) };
};
const all = SECRET_PATTERNS.join("|");

describe("007-public-ready", () => {
  describe("secretos", () => {
    it("RF-8.H1: los archivos versionados no tienen coincidencias con los patrones de claves", () => {
      const result = scanFiles(root, all);
      expect({ status: result.status, hits: result.hits }).toEqual({ status: "clean", hits: [] });
    });

    it("RF-8.E1: el historial no tiene coincidencias con los patrones de claves", () => {
      const result = scanHistory(root, all);
      expect({ status: result.status, hits: result.hits }).toEqual({ status: "clean", hits: [] });
    });

    it("RF-8.F1: un escaneo que no puede ejecutarse se informa como no corrido, nunca como limpio", () => {
      const dir = mkdtempSync(path.join(tmpdir(), "devbooster-007-"));
      try {
        expect(scanFiles(dir, all).status).toBe("not-run");
        expect(scanHistory(dir, all).status).toBe("not-run");
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it("RF-8.S1: los archivos versionados no contienen rutas de usuario", () => {
      const result = scanFiles(root, USER_PATHS);
      expect({ status: result.status, hits: result.hits }).toEqual({ status: "clean", hits: [] });
    });
  });
});
