import type { EnvConfig, Rule } from "../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { TypeScriptCodeAnalyzer } from "../../infrastructure/check/TypeScriptCodeAnalyzer.js";
import { YamlComposeParser } from "../../infrastructure/check/YamlComposeParser.js";
import { runCheck } from "./run-check.js";

const COLUMNS = ["name", "application", "required", "phase", "secret", "placeholders", "service", "aliases"];
const MANIFEST = "API_TOKEN|api|all|runtime|yes|REPLACE_ME|api|TOKEN\nOPTIONAL|api|-|runtime|no|-|-|-\n";
const EXCLUDES = ["node_modules", ".git", ".next", ".turbo", "dist", "build", "coverage", "__tests__", "test", "tests", "fixtures", "e2e"];

const envBase = (): EnvConfig => ({
  manifest: "config/variables.txt",
  columns: COLUMNS,
  delimiter: "|",
  sourceDirs: ["src"],
  readers: ["settings.get", "this.settings.getOrThrow"],
  excludeDirs: EXCLUDES,
  environments: [
    { name: "qa", compose: "qa.yml", example: ".env.qa.example", aliasesColumn: "aliases", services: { api: "backend-qa" }, allowEnvFile: false },
  ],
  placeholderPrefixes: ["CHANGE_THIS", "your-"],
  detectSecretLikeValues: true,
  mirror: { file: "generated.ts", exportName: "VARIABLES" },
});
type EnvType = "env-declared" | "env-mirror" | "env-delivery" | "env-secrets";
const rule = (type: EnvType, over: Partial<EnvConfig> & Record<string, unknown> = {}): Rule =>
  ({ id: type, type, severity: "blocker", exclude: [], ...envBase(), ...over }) as Rule;
const ALL: EnvType[] = ["env-declared", "env-mirror", "env-delivery", "env-secrets"];

const baseFiles = (): Record<string, string> => ({
  "config/variables.txt": MANIFEST,
  "src/index.ts": 'const x = process.env.API_TOKEN; const y = process.env["OPTIONAL"];',
  "qa.yml": "services:\n  backend-qa:\n    environment:\n      API_TOKEN: ${TOKEN}\n",
  ".env.qa.example": "TOKEN=REPLACE_ME\n",
  "generated.ts": `export const VARIABLES = ${JSON.stringify(MANIFEST)};`,
});

function ports(files: Record<string, string>, opts: { unlisted?: string[]; unreadable?: string[]; outside?: string[] } = {}) {
  const listed = Object.keys(files).filter(f => !opts.unlisted?.includes(f));
  return {
    files: { root: async () => "/repo", list: async () => listed } as RepositoryFiles,
    matcher: new PicomatchMatcher(),
    reader: {
      read: async (_root: string, file: string) => {
        if (opts.outside?.includes(file)) throw new Error("el archivo resuelve fuera del repositorio");
        if (opts.unreadable?.includes(file) || !(file in files)) throw new Error("no se pudo leer el archivo");
        return files[file];
      },
    },
    analyzer: new TypeScriptCodeAnalyzer(),
    compose: new YamlComposeParser(),
  };
}
const run = (files: Record<string, string>, rules: Rule[], opts: Parameters<typeof ports>[1] = {}) =>
  runCheck(ports(files, opts), { schema: 1, rules }, "/repo");
const only = (type: EnvType, files: Record<string, string>, over: Partial<EnvConfig> & Record<string, unknown> = {}, opts: Parameters<typeof ports>[1] = {}) =>
  run(files, [rule(type, over)], opts);
const withFiles = (over: Record<string, string>) => ({ ...baseFiles(), ...over });

describe("004-check-integrated-rules", () => {
  describe("env-declared (qagate: environment-manifest-plugin.spec.ts)", () => {
    it("RF-7.H1: dot, bracket, destructuring and configured readers are reported with their lines", async () => {
      const files = withFiles({
        "src/index.ts": 'process.env.NEW_ONE;\nprocess.env["NEW_TWO"];\nconst { NEW_THREE: renamed } = process.env;\nsettings.get<string>("NEW_FOUR");\nthis.settings.getOrThrow("NEW_FIVE");',
      });
      const r = await only("env-declared", files);
      expect(r.findings.map(f => f.line)).toEqual([1, 2, 3, 4, 5]);
      expect(r.findings.every(f => f.file === "src/index.ts")).toBe(true);
    });

    it("RF-7.E1: the same undeclared variable read twice in a file is reported once", async () => {
      const r = await only("env-declared", withFiles({ "src/index.ts": "process.env.NEW_ONE;\nprocess.env.NEW_ONE;" }));
      expect(r.findings).toHaveLength(1);
    });

    it("RF-7.F1: names that are not upper case are not variables", async () => {
      const r = await only("env-declared", withFiles({ "src/index.ts": 'process.env.lower;\nsettings.get("nested.key");' }));
      expect(r.findings).toEqual([]);
    });

    it("RF-7.S1: a source file with broken syntax is a parse-error and the check goes on", async () => {
      const r = await only("env-declared", withFiles({ "src/broken.ts": "const = ;" }));
      expect(r.findings.find(f => f.rule === "parse-error")).toMatchObject({ file: "src/broken.ts", severity: "blocker" });
    });

    it("RF-8.H1: comments, strings, tests, generated folders and unconfigured getters are ignored", async () => {
      const files = withFiles({
        "src/index.ts": '// process.env.COMMENT\nconst x = "process.env.STRING";\ncache.get("UNRELATED");\nsettings.get("nested.key");',
        "src/a.spec.ts": "process.env.TEST_ONLY;",
        "src/node_modules/x/index.js": "process.env.VENDORED;",
      });
      expect((await only("env-declared", files)).findings).toEqual([]);
    });

    it("RF-8.E1: a folder excluded by default (fixtures) is ignored", async () => {
      const r = await only("env-declared", withFiles({ "src/fixtures/x.ts": "process.env.FIXTURE_ONLY;" }));
      expect(r.findings).toEqual([]);
    });

    it("RF-8.F1: a source folder that is not excluded is analyzed", async () => {
      const r = await only("env-declared", withFiles({ "src/api/main.ts": "process.env.API_ONLY;" }));
      expect(r.findings.map(f => f.file)).toEqual(["src/api/main.ts"]);
    });

    it("RF-9.H1: a malformed manifest row is reported on its line", async () => {
      const files = withFiles({ "config/variables.txt": MANIFEST + MANIFEST.split("\n")[0] + "\nBROKEN|sensitive-unexpected-value\n" });
      const r = await only("env-declared", files);
      expect(r.findings.find(f => f.line === 4)).toMatchObject({ file: "config/variables.txt" });
      expect(r.findings.find(f => f.line === 4)?.message).toContain("columnas");
    });

    it("RF-9.E1: a duplicated variable is reported on its second row", async () => {
      const files = withFiles({ "config/variables.txt": MANIFEST + MANIFEST.split("\n")[0] + "\n" });
      const r = await only("env-declared", files);
      expect(r.findings.find(f => f.line === 3)?.message).toContain("API_TOKEN");
    });

    it("RF-9.F1: invalid requirement, phase, secret flag or alias gives one finding per row", async () => {
      const bad = ["A_ONE|api|nope|runtime|no|-|-|-", "A_TWO|api|all|later|no|-|-|-", "A_THREE|api|all|runtime|maybe|-|-|-", "A_FOUR|api|all|runtime|no|-|-|lower"].join("\n");
      const r = await only("env-declared", withFiles({ "config/variables.txt": MANIFEST + bad + "\n" }));
      expect(r.findings.filter(f => f.file === "config/variables.txt").map(f => f.line)).toEqual([3, 4, 5, 6]);
    });

    it("RF-9.S1: no output contains the values of a malformed row", async () => {
      const files = withFiles({ "config/variables.txt": MANIFEST + "BROKEN|sensitive-unexpected-value\n" });
      const r = await only("env-declared", files);
      expect(JSON.stringify(r.findings)).not.toContain("sensitive-unexpected-value");
    });

    it("RF-11.E1: env-declared does not need a mirror", async () => {
      const r = await only("env-declared", baseFiles(), { mirror: undefined });
      expect(r.findings).toEqual([]);
    });
  });

  describe("env-mirror", () => {
    it("RF-10.H1: a drifted mirror is reported in the mirror file at line 1", async () => {
      const r = await only("env-mirror", withFiles({ "generated.ts": 'export const VARIABLES = "different";' }));
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0]).toMatchObject({ file: "generated.ts", line: 1 });
    });

    it("RF-10.E1: line-ending differences are normalized", async () => {
      const r = await only("env-mirror", withFiles({ "config/variables.txt": MANIFEST.replace(/\n/g, "\r\n") }));
      expect(r.findings).toEqual([]);
    });

    it("RF-10.F1: a missing or non-literal export is a difference", async () => {
      const r = await only("env-mirror", withFiles({ "generated.ts": 'export const OTHER = "x"; export const VARIABLES = build();' }));
      expect(r.findings).toHaveLength(1);
    });

    it("RF-10.S1: the mirror is read, never executed", async () => {
      const r = await only("env-mirror", withFiles({ "generated.ts": 'throw Error("DO NOT EXECUTE"); export const VARIABLES = `different`;' }));
      expect(r.findings[0].file).toBe("generated.ts");
    });

    it("RF-11.H1 (rule): an env-mirror rule without a mirror is an error", async () => {
      await expect(only("env-mirror", baseFiles(), { mirror: undefined })).rejects.toThrow(/mirror/);
    });

    it("RF-11.F1: a mirror file that does not exist is an error", async () => {
      const files = baseFiles();
      delete files["generated.ts"];
      await expect(only("env-mirror", files)).rejects.toThrow(/generated\.ts/);
    });
  });

  describe("env-delivery", () => {
    it("RF-12.H1: a project with other names, aliases and a literal mirror passes every env rule", async () => {
      const r = await run(baseFiles(), ALL.map(type => rule(type)));
      expect(r.findings).toEqual([]);
    });

    it("RF-12.H2: a required variable missing from the service is reported in the Compose file", async () => {
      const r = await only("env-delivery", withFiles({ "qa.yml": "services: {backend-qa: {environment: {OTHER: x}}}" }));
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0]).toMatchObject({ file: "qa.yml", line: 1 });
    });

    it("RF-12.E1: map with anchors and merge, list and flow forms count as delivered", async () => {
      const forms = [
        "x-env: &base\n  API_TOKEN: ${TOKEN}\nservices:\n  backend-qa:\n    environment:\n      <<: *base\n",
        "services:\n  backend-qa:\n    environment:\n      - API_TOKEN=abc\n",
        "services: {backend-qa: {environment: [API_TOKEN]}}",
      ];
      for (const compose of forms) expect((await only("env-delivery", withFiles({ "qa.yml": compose }))).findings).toEqual([]);
    });

    it("RF-12.E2: env_file counts only when the environment opts in", async () => {
      const files = withFiles({ "qa.yml": "services: {backend-qa: {env_file: [{path: .env.qa}]}}" });
      expect((await only("env-delivery", files)).findings).toHaveLength(1);
      const env = { ...envBase().environments[0], allowEnvFile: true };
      expect((await only("env-delivery", files, { environments: [env] })).findings).toEqual([]);
    });

    it("RF-12.F1: an empty env_file cannot bypass the delivery check", async () => {
      const files = withFiles({ "qa.yml": "services: {backend-qa: {env_file: []}}" });
      const env = { ...envBase().environments[0], allowEnvFile: true };
      expect((await only("env-delivery", files, { environments: [env] })).findings).toHaveLength(1);
    });

    it("RF-13.H1: a required variable whose alias is not in the example is reported there", async () => {
      const r = await only("env-delivery", withFiles({ ".env.qa.example": "" }));
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0]).toMatchObject({ file: ".env.qa.example", line: 1 });
    });

    it("RF-13.E1: build-only and optional entries are not required", async () => {
      const files = withFiles({ "config/variables.txt": MANIFEST.replace("all|runtime", "all|build"), "qa.yml": "services: {}", ".env.qa.example": "" });
      expect((await only("env-delivery", files)).findings).toEqual([]);
    });

    it("RF-13.F1: an environment without an example skips the example check", async () => {
      const env = { ...envBase().environments[0], example: undefined };
      const r = await only("env-delivery", withFiles({ ".env.qa.example": "" }), { environments: [env] });
      expect(r.findings).toEqual([]);
    });

    it("RF-14.H1: a required variable whose service has no mapping is an error naming env and service", async () => {
      const env = { ...envBase().environments[0], services: {} };
      await expect(only("env-delivery", baseFiles(), { environments: [env] })).rejects.toThrow(/qa.*api|api.*qa/);
    });

    it("RF-14.E1: an entry without a service is not checked against Compose", async () => {
      const files = withFiles({ "config/variables.txt": "X_VAR|api|all|runtime|no|-|-|-\n", "qa.yml": "services: {}", ".env.qa.example": "" });
      expect((await only("env-delivery", files)).findings).toEqual([]);
    });

    it("RF-14.F1: a Compose file that cannot be parsed is an error naming the file", async () => {
      await expect(only("env-delivery", withFiles({ "qa.yml": "services: [broken" }))).rejects.toThrow(/Compose.*qa\.yml|qa\.yml.*Compose/);
    });

    it("RF-14.S1: the error never contains the Compose text", async () => {
      const secret = "never-print-this-secret";
      const error = await only("env-delivery", withFiles({ "qa.yml": `services: [${secret}` })).catch((e: Error) => e);
      expect(String(error)).not.toContain(secret);
    });
  });

  describe("env-secrets", () => {
    const SECRET = "aB3dE5gH7jK9mN1pQ3sT5vX7zA9cE1gH";

    it("RF-15.H1: a real-looking example value is reported on its line", async () => {
      const r = await only("env-secrets", withFiles({ ".env.qa.example": `export TOKEN="${SECRET}"\n` }));
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0]).toMatchObject({ file: ".env.qa.example", line: 1 });
    });

    it("RF-15.E1: a known placeholder of the variable is not reported", async () => {
      expect((await only("env-secrets", baseFiles())).findings).toEqual([]);
    });

    it("RF-15.F1: empty values and placeholder prefixes are not reported", async () => {
      const files = withFiles({ ".env.qa.example": "TOKEN=\nOTHER=CHANGE_THIS_value\n" });
      expect((await only("env-secrets", files)).findings).toEqual([]);
    });

    it("RF-15.S1: the secret value is never in the output", async () => {
      const r = await only("env-secrets", withFiles({ ".env.qa.example": `export TOKEN="${SECRET}"\n` }));
      expect(JSON.stringify(r.findings)).not.toContain(SECRET);
    });
  });

  describe("files and severity", () => {
    it("RF-16.H1: a declared file that does not exist is an error naming it", async () => {
      const files = baseFiles();
      delete files["qa.yml"];
      await expect(only("env-delivery", files)).rejects.toThrow(/qa\.yml/);
    });

    it("RF-16.E1: a file that Git does not list counts as missing", async () => {
      await expect(only("env-delivery", baseFiles(), {}, { unlisted: [".env.qa.example"] })).rejects.toThrow(/\.env\.qa\.example/);
    });

    it("RF-16.F1: an unreadable file is an error with the reason", async () => {
      await expect(only("env-delivery", baseFiles(), {}, { unreadable: ["qa.yml"] })).rejects.toThrow(/no se pudo leer/);
    });

    it("RF-16.S1: a file resolving outside the repository is an error, not read", async () => {
      await expect(only("env-mirror", baseFiles(), {}, { outside: ["generated.ts"] })).rejects.toThrow(/fuera del repositorio/);
    });

    it("RF-16.F1 (sourceDirs): a missing source directory is an error", async () => {
      await expect(only("env-declared", baseFiles(), { sourceDirs: ["nothing"] })).rejects.toThrow(/nothing/);
    });

    it("RF-18.H1: severity, message, hint and adr of the rule apply", async () => {
      const r = await only("env-declared", withFiles({ "src/index.ts": "process.env.NEW_ONE;" }), { severity: "warn", message: "Declara la variable", hint: "Añádela al manifiesto", adr: "ADR-9" });
      expect(r.findings[0]).toMatchObject({ severity: "warn", message: "Declara la variable", hint: "Añádela al manifiesto", adr: "ADR-9" });
      expect(r.exitCode).toBe(0);
    });

    it("RF-18.E1: a finding without its own line gets line 1 and blocks", async () => {
      const r = await only("env-mirror", withFiles({ "generated.ts": 'export const VARIABLES = "x";' }));
      expect(r.findings[0]).toMatchObject({ severity: "blocker", line: 1 });
      expect(r.exitCode).toBe(1);
    });
  });
});
