import type { CheckConfig } from "../../../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../../../domain/ports/RepositoryFiles.js";
import { PicomatchMatcher } from "../../../check/PicomatchMatcher.js";
import { executeCheck, type CheckCommandPorts } from "./check.js";

const config = (adr?: string): CheckConfig => ({
  schema: 1,
  rules: [
    {
      id: "shape",
      type: "folder-structure",
      severity: "blocker",
      exclude: [],
      folders: ["src/features/*"],
      require: ["index.ts"],
      ...(adr === undefined ? {} : { adr }),
    },
  ],
});

function setup(cfg: CheckConfig, list: string[] | Error = ["src/features/a/x.ts"]) {
  const out: string[] = [];
  const err: string[] = [];
  const files: RepositoryFiles = {
    root: async () => "/repo",
    list: async () => {
      if (list instanceof Error) throw list;
      return list;
    },
  };
  const ports: CheckCommandPorts = { files, matcher: new PicomatchMatcher(), loadConfig: async () => ({ config: cfg }) };
  const run = (format?: string) => executeCheck({ format }, "/repo", ports, { stdout: t => void out.push(t), stderr: t => void err.push(t) });
  return { run, out: () => out.join(""), err: () => err.join("") };
}

describe("002-check-structure-rules", () => {
  describe("002 output with adr", () => {
    it("RF-3.H1: the finding carries adr in JSON and a Decisión line in text", async () => {
      const json = setup(config("ADR-12"));
      await json.run("json");
      expect(JSON.parse(json.out()).findings[0].adr).toBe("ADR-12");
      const text = setup(config("ADR-12"));
      await text.run();
      expect(text.out()).toContain("Decisión: ADR-12");
    });

    it("RF-3.E1: without adr there is no key and no Decisión line", async () => {
      const json = setup(config());
      await json.run("json");
      expect(Object.keys(JSON.parse(json.out()).findings[0])).toEqual(["rule", "severity", "file", "line", "message", "hint"]);
      const text = setup(config());
      await text.run();
      expect(text.out()).not.toContain("Decisión");
    });

    it("RF-3.S1: an adr with control characters is escaped in text and stays valid JSON", async () => {
      const adr = "ADR\n12\u0007";
      const text = setup(config(adr));
      await text.run();
      expect(text.out()).not.toContain("ADR\n12");
      expect(text.out()).toContain("ADR\\u000a12\\u0007");
      const json = setup(config(adr));
      await json.run("json");
      expect(JSON.parse(json.out()).findings[0].adr).toBe(adr);
    });

    it("RF-4.F1: a Git failure while listing gives exit 2 with the error and no partial result", async () => {
      const t = setup(config(), new Error("fatal: corrupt index"));
      expect(await t.run()).toBe(2);
      expect(t.err()).toContain("fatal: corrupt index");
      expect(t.out()).toBe("");
    });
  });
});
