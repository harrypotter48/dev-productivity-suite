import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FileReader } from "../../domain/ports/FileReader.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { ConfigResolver } from "./ConfigResolver.js";

const CFG = ".devbooster/config.yaml";
const rule = (id: string, extra = "") => `  - id: ${id}
    type: file-naming
    include: ["src/**"]
    patterns: ["*.ts"]
${extra}`;
const doc = (head: string, ...rules: string[]) => `schema: 1\n${head}rules:\n${rules.join("")}`;
const preset = (head: string, ...rules: string[]) => doc(head, ...rules);

function repo(files: Record<string, string>, opts: { unlisted?: string[]; outside?: string[]; version?: string } = {}) {
  const listed = Object.keys(files).filter(f => !opts.unlisted?.includes(f));
  const filesPort: RepositoryFiles = { root: async () => "/repo", list: async () => listed };
  const reader: FileReader = {
    read: async (_root, file) => {
      if (opts.outside?.includes(file)) throw new Error("el archivo resuelve fuera del repositorio");
      if (!(file in files)) throw new Error("no se pudo leer el archivo");
      return files[file];
    },
  };
  return new ConfigResolver({ files: filesPort, reader, toolVersion: opts.version ?? "1.4.0" });
}
const resolve = (files: Record<string, string>, opts: Parameters<typeof repo>[1] = {}, configPath?: string) =>
  repo(files, opts).resolve("/repo", "/repo", configPath);
const errors = async (files: Record<string, string>, opts: Parameters<typeof repo>[1] = {}) => ((await resolve(files, opts)).errors ?? []).join("\n");

describe("006-check-presets", () => {
  describe("ConfigResolver", () => {
    it("RF-1.H1: the root config and a package config are both discovered", async () => {
      const result = await resolve({ [CFG]: doc("", rule("a")), [`packages/api/${CFG}`]: doc("", rule("b")) });
      expect(result.scopes?.map(s => s.dir)).toEqual(["", "packages/api"]);
    });

    it("RF-1.E1: --config uses only that file with the whole repo as scope", async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-explicit-"));
      try {
        const file = path.join(dir, "alt.yaml");
        fs.writeFileSync(file, doc("", rule("alt")));
        const result = await repo({ [CFG]: doc("", rule("a")), [`packages/api/${CFG}`]: doc("", rule("b")) }).resolve("/repo", dir, "alt.yaml");
        expect(result.scopes?.map(s => [s.dir, s.rules.map(r => r.rule.id)])).toEqual([["", ["alt"]]]);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it("RF-1.F1: a config that Git does not list is not discovered", async () => {
      const result = await resolve({ [CFG]: doc("", rule("a")), [`packages/api/${CFG}`]: doc("", rule("b")) }, { unlisted: [`packages/api/${CFG}`] });
      expect(result.scopes?.map(s => s.dir)).toEqual([""]);
    });

    it("RF-1.S1: a config that resolves outside the repository is an error, not read", async () => {
      const text = await errors({ [CFG]: doc("", rule("a")), [`packages/api/${CFG}`]: "x" }, { outside: [`packages/api/${CFG}`] });
      expect(text).toContain("fuera del repositorio");
    });

    it("RF-7.H1: no config anywhere is an error naming the expected file", async () => {
      expect(await errors({ "src/a.ts": "x" })).toContain(".devbooster/config.yaml");
    });

    it("RF-7.E1: only a package config is enough", async () => {
      const result = await resolve({ [`packages/api/${CFG}`]: doc("", rule("b")) });
      expect(result.scopes?.map(s => s.dir)).toEqual(["packages/api"]);
    });

    it("RF-7.F1 / AMEND-CHECK-NO-RULES: a root config can have an empty rules list", async () => {
      expect(await resolve({ [CFG]: "schema: 1\nrules: []\n" })).toEqual({
        scopes: [{ dir: "", rules: [] }],
      });
    });

    it("RF-8.H1: extends are applied in order and the own rules replace them all", async () => {
      const files = {
        [CFG]: doc('extends: ["devbooster:react-next", "./presets/team.yaml"]\n', rule("naming")),
        "presets/team.yaml": preset("", `  - id: react-next-structure
    type: folder-structure
    folders: ["app"]
    require: ["layout.tsx"]
`),
      };
      const result = await resolve(files);
      const rules = result.scopes?.[0].rules ?? [];
      const structure = rules.find(r => r.rule.id === "react-next-structure");
      expect(structure?.layer).toBe("preset ./presets/team.yaml");
      expect(structure?.rule).toMatchObject({ require: ["layout.tsx"] });
      expect(rules.find(r => r.rule.id === "naming")?.layer).toBe("raíz");
    });

    it("RF-8.E1: extends as a single text is accepted", async () => {
      const result = await resolve({ [CFG]: doc("extends: devbooster:react\n", rule("naming")) });
      expect(result.errors).toBeUndefined();
      expect(result.scopes?.[0].rules.map(r => r.rule.id)).toContain("react-structure");
    });

    it("RF-8.F1: presets that extend each other are a cycle error with the path", async () => {
      const files = {
        [CFG]: doc("extends: ./a.yaml\n", rule("naming")),
        "a.yaml": preset("extends: ./b.yaml\n", rule("a")),
        "b.yaml": preset("extends: ./a.yaml\n", rule("b")),
      };
      expect(await errors(files)).toMatch(/ciclo/i);
    });

    it("RF-8.S1: an extends chain deeper than five levels is an error", async () => {
      const files: Record<string, string> = { [CFG]: doc("extends: ./p0.yaml\n", rule("naming")) };
      for (let i = 0; i < 8; i++) files[`p${i}.yaml`] = preset(i < 7 ? `extends: ./p${i + 1}.yaml\n` : "", rule(`r${i}`));
      expect(await errors(files)).toContain("5 niveles");
    });

    it("RF-9.H1: a local preset is loaded and validated with the same schema", async () => {
      const files = { [CFG]: doc("extends: ./presets/web.yaml\n", rule("naming")), "presets/web.yaml": preset("", rule("from-preset")) };
      expect((await resolve(files)).scopes?.[0].rules.map(r => r.rule.id)).toEqual(["from-preset", "naming"]);
    });

    it("RF-9.E1: a relative reference inside a preset resolves from the declaring file", async () => {
      const files = {
        [CFG]: doc("extends: ./presets/web.yaml\n", rule("naming")),
        "presets/web.yaml": preset("extends: ./base/common.yaml\n", rule("web")),
        "presets/base/common.yaml": preset("", rule("common")),
      };
      expect((await resolve(files)).scopes?.[0].rules.map(r => r.rule.id)).toEqual(["common", "web", "naming"]);
    });

    it("RF-9.F1: a preset with a version key is rejected naming the file and the key", async () => {
      const files = { [CFG]: doc("extends: ./p.yaml\n", rule("naming")), "p.yaml": preset('version: "^1.0.0"\n', rule("x")) };
      const text = await errors(files);
      expect(text).toContain("p.yaml");
      expect(text).toContain("version");
    });

    it.each([
      ["../../fuera.yaml", {}],
      ["/abs/preset.yaml", {}],
      ["./hidden.yaml", { unlisted: ["hidden.yaml"] }],
      ["./link.yaml", { outside: ["link.yaml"] }],
    ])("RF-9.S1: the reference %s is rejected without reading it", async (ref, opts) => {
      const files = { [CFG]: doc(`extends: ${ref}\n`, rule("naming")), "hidden.yaml": "x", "link.yaml": "x" };
      expect((await resolve(files, opts as Parameters<typeof repo>[1])).errors?.length).toBeGreaterThan(0);
    });

    it("RF-10.H1: a preset rule that downgrades with a reason is accepted and keeps its layer", async () => {
      const files = {
        [CFG]: doc("extends: ./p.yaml\n", rule("naming")),
        "p.yaml": preset("", rule("soft", "    severity: warn\n    reason: suave\n")),
      };
      const rule1 = (await resolve(files)).scopes?.[0].rules.find(r => r.rule.id === "soft");
      expect(rule1).toMatchObject({ layer: "preset ./p.yaml", rule: { severity: "warn", reason: "suave" } });
    });

    it("RF-10.F1: a preset rule that downgrades without a reason is an error naming the preset", async () => {
      const files = { [CFG]: doc("extends: ./p.yaml\n", rule("naming")), "p.yaml": preset("", rule("soft", "    severity: warn\n")) };
      const text = await errors(files);
      expect(text).toContain("p.yaml");
      expect(text).toContain("reason");
    });

    it("RF-10.E1 (resolver): the project can raise a preset rule back to blocker", async () => {
      const files = {
        [CFG]: doc("extends: ./p.yaml\n", "  - id: soft\n    severity: blocker\n"),
        "p.yaml": preset("", rule("soft", "    severity: warn\n    reason: suave\n")),
      };
      const result = await resolve(files);
      expect(result.errors).toBeUndefined();
      expect(result.scopes?.[0].rules[0].rule).toMatchObject({ id: "soft", severity: "blocker" });
    });

    it("RF-11.E1 (names): the three built-in presets each declare their structure rule", async () => {
      for (const [name, id] of [["react", "react-structure"], ["react-next", "react-next-structure"], ["react-vite", "react-vite-structure"]]) {
        const result = await resolve({ [CFG]: doc(`extends: devbooster:${name}\n`, rule("naming")) });
        expect(result.scopes?.[0].rules.some(r => r.rule.id === id && r.layer === `preset devbooster:${name}`)).toBe(true);
      }
    });

    it("RF-12.H1: an unknown built-in preset is an error listing the available ones", async () => {
      const text = await errors({ [CFG]: doc("extends: devbooster:no-existe\n", rule("naming")) });
      for (const name of ["react", "react-next", "react-vite"]) expect(text).toContain(name);
    });

    it("RF-12.E1: built-in preset names are case sensitive", async () => {
      expect(await errors({ [CFG]: doc("extends: devbooster:React-Next\n", rule("naming")) })).toContain("react-next");
    });

    it("RF-12.F1: a built-in reference without a name is an error", async () => {
      expect((await resolve({ [CFG]: doc("extends: devbooster:\n", rule("naming")) })).errors?.length).toBeGreaterThan(0);
    });

    it("RF-13.H1 (resolver): a version range that the running version satisfies is accepted", async () => {
      const result = await resolve({ [CFG]: doc('version: "^1.0.0"\n', rule("naming")) });
      expect(result.errors).toBeUndefined();
    });

    it("RF-13.F1 (resolver): a range the running version does not satisfy names both versions", async () => {
      const text = await errors({ [CFG]: doc('version: "^2.0.0"\n', rule("naming")) });
      expect(text).toContain("^2.0.0");
      expect(text).toContain("1.4.0");
    });

    it("RF-13.S1 (resolver): version in a package config, or a value such as latest, is an error", async () => {
      expect(await errors({ [CFG]: doc("", rule("a")), [`packages/api/${CFG}`]: doc('version: "^1.0.0"\n', rule("b")) })).toContain("version");
      expect((await resolve({ [CFG]: doc('version: "latest"\n', rule("naming")) })).errors?.length).toBeGreaterThan(0);
    });

    it("RF-5.F1: severity off without a reason is an error naming the rule", async () => {
      const text = await errors({ [CFG]: doc("", "  - id: naming\n    type: file-naming\n    include: [\"src/**\"]\n    patterns: [\"*.ts\"]\n    severity: off\n") });
      expect(text).toContain("naming");
      expect(text).toContain("reason");
    });

    it("RF-4.F1 (resolver): redeclaring an id with another type names the id and both configs", async () => {
      const text = await errors({
        [CFG]: doc("", rule("naming")),
        [`packages/api/${CFG}`]: doc("", "  - id: naming\n    type: forbidden-code\n    include: [\"src/**\"]\n    forbid: { call: [\"eval\"] }\n"),
      });
      expect(text).toContain("naming");
      expect(text).toContain("packages/api");
    });
  });
});
