import { PicomatchMatcher } from "../../../check/PicomatchMatcher.js";
import type { CheckConfig } from "../../../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../../../domain/ports/RepositoryFiles.js";
import { executeCheck, type CheckCommandPorts, type CheckIO } from "./check.js";

const CONFIG: CheckConfig = {
  schema: 1,
  rules: [{ id: "hooks-naming", type: "file-naming", severity: "blocker", include: ["src/hooks/**"], exclude: [], patterns: ["*.hook.ts"] }],
};

function setup(opts: { list?: string[] | Error; config?: CheckConfig; errors?: string[]; root?: Error } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  let loadCalls = 0;
  const loadConfig: CheckCommandPorts["loadConfig"] = async () => {
    loadCalls += 1;
    return opts.errors ? { errors: opts.errors } : { config: opts.config ?? CONFIG };
  };
  const files: RepositoryFiles = {
    root: async () => {
      if (opts.root) throw opts.root;
      return "/repo";
    },
    list: async () => {
      if (opts.list instanceof Error) throw opts.list;
      return opts.list ?? [];
    },
  };
  const ports: CheckCommandPorts = { files, matcher: new PicomatchMatcher(), loadConfig };
  const io: CheckIO = { stdout: t => void out.push(t), stderr: t => void err.push(t) };
  const run = (options: { config?: string; format?: string } = {}) => executeCheck(options, "/repo", ports, io);
  return { run, out: () => out.join(""), err: () => err.join(""), loadCalls: () => loadCalls, io, ports };
}

describe("001-devbooster-check-core", () => {
  describe("check command", () => {
    it("RF-1.F1: a Git failure while listing gives exit 2 with the Git error and no partial result", async () => {
      const t = setup({ list: new Error("fatal: corrupt index") });
      expect(await t.run()).toBe(2);
      expect(t.err()).toContain("fatal: corrupt index");
      expect(t.out()).toBe("");
    });

    it("RF-10.F1: a config error wins over any finding: exit 2", async () => {
      const t = setup({ list: ["src/hooks/a.ts"], errors: ["rules[0].type: desconocido"] });
      expect(await t.run()).toBe(2);
    });

    it("RF-11.F1: a closed stdout does not hang and keeps the exit code of the findings", async () => {
      const t = setup({ list: ["src/hooks/a.ts"] });
      const broken = { stdout: () => { throw Object.assign(new Error("EPIPE"), { code: "EPIPE" }); }, stderr: () => undefined };
      expect(await executeCheck({}, "/repo", t.ports, broken)).toBe(1);
    });

    it("RF-12.H1: text output groups findings by file and ends with a summary", async () => {
      const t = setup({ list: ["src/hooks/a.ts", "src/hooks/b.ts"] });
      await t.run();
      const text = t.out();
      expect(text).toContain("src/hooks/a.ts");
      expect(text).toContain("src/hooks/b.ts");
      expect(text).toContain("hooks-naming");
      expect(text).toContain("blocker");
      expect(text).toContain("Patrones aceptados: *.hook.ts");
      expect(text).toContain("Resumen: 2 blocker, 0 warn, 0 info");
    });

    it("RF-12.E1: without findings the summary shows zero counts", async () => {
      const t = setup({ list: ["src/hooks/a.hook.ts"] });
      expect(await t.run()).toBe(0);
      expect(t.out()).toContain("Resumen: 0 blocker, 0 warn, 0 info");
    });

    it("RF-13.H1: JSON output has schema, six-field findings and a summary", async () => {
      const t = setup({ list: ["src/hooks/a.ts"] });
      await t.run({ format: "json" });
      const doc = JSON.parse(t.out());
      expect(doc.schema).toBe(1);
      expect(Object.keys(doc.findings[0])).toEqual(["rule", "severity", "file", "line", "message", "hint"]);
      expect(doc.summary).toEqual({ blocker: 1, warn: 0, info: 0 });
    });

    it("RF-13.E1: JSON output without findings has an empty list and zero summary", async () => {
      const t = setup({ list: [] });
      expect(await t.run({ format: "json" })).toBe(0);
      expect(JSON.parse(t.out())).toEqual({ schema: 1, findings: [], summary: { blocker: 0, warn: 0, info: 0 } });
    });

    it("RF-13.F1: stdout contains only the JSON document", async () => {
      const t = setup({ list: ["src/hooks/a.ts"] });
      await t.run({ format: "json" });
      expect(() => JSON.parse(t.out())).not.toThrow();
      expect(t.out()).not.toContain("\u001b");
      expect(t.err()).toBe("");
    });

    it("RF-13.S1: file names with quotes and control characters keep the JSON valid", async () => {
      const name = 'src/hooks/we"ird\nname.ts';
      const t = setup({ list: [name] });
      await t.run({ format: "json" });
      expect(JSON.parse(t.out()).findings[0].file).toBe(name);
    });

    it("RF-6.S1: file names with control characters are printed escaped in text", async () => {
      const t = setup({ list: ["src/hooks/we\nird.ts"] });
      await t.run();
      expect(t.out()).not.toContain("we\nird");
      expect(t.out()).toContain("we\\u000aird");
    });

    it("RF-15.H1: --format text prints text and uses the findings exit code", async () => {
      const t = setup({ list: ["src/hooks/a.ts"] });
      expect(await t.run({ format: "text" })).toBe(1);
      expect(t.out()).toContain("Resumen");
    });

    it("RF-15.E1: the format value is case sensitive", async () => {
      const t = setup();
      expect(await t.run({ format: "JSON" })).toBe(2);
    });

    it("RF-15.F1: an unknown format gives exit 2, lists the valid values and evaluates nothing", async () => {
      const t = setup();
      expect(await t.run({ format: "xml" })).toBe(2);
      expect(t.err()).toContain("text");
      expect(t.err()).toContain("json");
      expect(t.loadCalls()).toBe(0);
    });

    it("RF-16.H1: in JSON mode a missing config goes to stderr with an empty stdout", async () => {
      const t = setup({ errors: ["No se encontró el config"] });
      expect(await t.run({ format: "json" })).toBe(2);
      expect(t.err()).toContain("No se encontró el config");
      expect(t.out()).toBe("");
    });

    it("RF-16.E1: in JSON mode every config error goes to stderr", async () => {
      const t = setup({ errors: ["rules[0].type: a", "rules[1].id: b", "schema: c"] });
      await t.run({ format: "json" });
      for (const line of ["rules[0].type: a", "rules[1].id: b", "schema: c"]) expect(t.err()).toContain(line);
      expect(t.out()).toBe("");
    });

    it("RF-16.F1: in JSON mode a directory outside Git gives exit 2 with an empty stdout", async () => {
      const t = setup({ root: new Error("check requiere un repo Git") });
      expect(await t.run({ format: "json" })).toBe(2);
      expect(t.err()).toContain("repo Git");
      expect(t.out()).toBe("");
    });
  });
});
