// 008-check-debt B1 — configuración de ESLint y paso de lint en el CI (RF-1, RF-2, RF-4).
// Usa la API de ESLint sobre texto en memoria con la ruta de un archivo real del proyecto; no corre el lint del repositorio.
// Los IDs RF-n.Xk son los de specs/changes/008-check-debt/spec.md.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import yaml from "yaml";

const root = process.cwd();
const load = (rel: string): string => readFileSync(path.join(root, rel), "utf8");
const eslintrc = (): any => JSON.parse(load(".eslintrc.json"));
const { ESLint } = createRequire(path.join(root, "package.json"))("eslint") as { ESLint: new (options: object) => { lintText: (code: string, options: { filePath: string }) => Promise<Array<{ messages: Array<{ ruleId: string | null; message: string; severity: number }> }>> } };
const FILE = path.join(root, "src/main.ts");
const lint = async (code: string) => {
  const [result] = await new ESLint({ cwd: root }).lintText(code, { filePath: FILE });
  return result.messages;
};
const TIMEOUT = 60_000;
const SHA = /@[0-9a-f]{40}(\s|$)/;
const ci = (): any => yaml.parse(load(".github/workflows/ci.yml"));
const stepsOf = (workflow: any): any[] => Object.values<any>(workflow.jobs).flatMap(job => job.steps ?? []);

describe("008-check-debt", () => {
  describe("ESLint configuration", () => {
    it("RF-1.H1: the configuration loads without missing rule definitions or resolver errors", async () => {
      const messages = await lint('export const a = 1;\n');
      expect(messages.map(m => m.message).filter(m => /Definition for rule|invalid interface loaded as resolver/.test(m))).toEqual([]);
    }, TIMEOUT);

    it("RF-1.E1: prettier, no-var and prefer-const stay as errors", () => {
      const rules = eslintrc().rules;
      expect(rules["prettier/prettier"]).toBe("error");
      expect(rules["no-var"]).toBe("error");
      expect(rules["prefer-const"]).toBe("error");
    });

    it("RF-1.F1: the rule that does not exist is gone", () => {
      expect(Object.keys(eslintrc().rules)).not.toContain("@typescript-eslint/prefer-const");
    });

    it("RF-2.H1: an import with the .js suffix of a .ts file has no extension or resolution error", async () => {
      const messages = await lint('import { runCLI } from "./infrastructure/cli/DevBoosterCLI.js";\n\nexport const a = runCLI;\n');
      expect(messages.filter(m => m.ruleId === "import/extensions" || m.ruleId === "import/no-unresolved")).toEqual([]);
    }, TIMEOUT);

    it("RF-2.E1: an import with the .ts suffix is an import/extensions error", async () => {
      const messages = await lint('import { runCLI } from "./infrastructure/cli/DevBoosterCLI.ts";\n\nexport const a = runCLI;\n');
      expect(messages.some(m => m.ruleId === "import/extensions" && m.severity === 2)).toBe(true);
    }, TIMEOUT);

    it("RF-2.F1: an import of a file that does not exist is reported as import/no-unresolved", async () => {
      const messages = await lint('import { x } from "./nope-no-existe.js";\n\nexport const a = x;\n');
      expect(messages.some(m => m.ruleId === "import/no-unresolved")).toBe(true);
    }, TIMEOUT);
  });

  describe("lint:fix of the owner (RF-3)", () => {
    // RF-3 lo ejecuta y verifica el dueño con `yarn lint` y `yarn lint:fix`; no hay forma de comprobarlo desde un test sin correr el lint de todo el repositorio.
    it.todo("RF-3.H1: the formatting commit only changes spaces, quotes, commas and import order (reviewed on the style commit)");
    it.todo("RF-3.E1: the full suite has the same number of tests and all pass before and after (owner: yarn test)");
    it.todo("RF-3.F1: yarn lint after the formatting ends with errors, so the block is not closed (owner: yarn lint)");
    it.todo("RF-3.S: n/a — formatting without external input");
  });

  describe("CI lint step", () => {
    const runs = (): string[] => stepsOf(ci()).map(s => String(s.run ?? ""));

    it("RF-4.H1: the CI has a yarn lint step", () => {
      expect(existsSync(path.join(root, ".github/workflows/ci.yml"))).toBe(true);
      expect(runs().some(r => r.trim() === "yarn lint")).toBe(true);
    });

    it("RF-4.E1: the order is install, lint, build, test", () => {
      const index = (text: string) => runs().findIndex(r => r.includes(text));
      expect(index("yarn install --immutable")).toBeGreaterThanOrEqual(0);
      expect(index("yarn install --immutable")).toBeLessThan(index("yarn lint"));
      expect(index("yarn lint")).toBeLessThan(index("yarn build"));
      expect(index("yarn build")).toBeLessThan(index("yarn test"));
    });

    it("RF-4.F1: the lint step cannot fail silently", () => {
      const step = stepsOf(ci()).find(s => String(s.run ?? "").trim() === "yarn lint");
      expect(step).toBeDefined();
      expect(step["continue-on-error"]).toBeUndefined();
    });

    it("RF-4.S1: permissions stay read-only and every action stays pinned by SHA", () => {
      const workflow = ci();
      expect(workflow.permissions).toEqual({ contents: "read" });
      const uses = load(".github/workflows/ci.yml").split("\n").filter(l => /^\s*-?\s*uses:/.test(l));
      expect(uses.length).toBeGreaterThan(0);
      for (const line of uses) expect(line).toMatch(SHA);
    });
  });
});
