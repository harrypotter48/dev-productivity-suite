// 007-public-ready B2 + B3 — workflow de CI, workflow de release y configuración de release-please (RF-4, RF-5, RF-6).
// Analiza los archivos con el paquete yaml; no ejecuta GitHub Actions. Los IDs RF-n.Xk son los de specs/changes/007-public-ready/spec.md.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import yaml from "yaml";

const root = process.cwd();
const load = (rel: string): string => readFileSync(path.join(root, rel), "utf8");
const yamlOf = (rel: string): any => yaml.parse(load(rel));
const SHA = /@[0-9a-f]{40}(\s|$)/;
const stepsOf = (workflow: any): any[] => Object.values<any>(workflow.jobs).flatMap((job) => job.steps ?? []);
const usesOf = (rel: string): string[] => load(rel).split("\n").filter((l) => /^\s*-?\s*uses:/.test(l));
const triggers = (workflow: any): any => workflow.on ?? workflow[true as unknown as string];

describe("007-public-ready", () => {
  describe("CI", () => {
    const file = ".github/workflows/ci.yml";

    it("RF-4.H1: se activa con pull_request y con push a main", () => {
      expect(existsSync(path.join(root, file))).toBe(true);
      const on = triggers(yamlOf(file));
      expect(Object.keys(on)).toEqual(expect.arrayContaining(["pull_request", "push"]));
      expect(on.push.branches).toContain("main");
    });

    it("RF-4.E1: ejecuta install, build y test en ese orden", () => {
      const runs = stepsOf(yamlOf(file)).map((s) => String(s.run ?? ""));
      const at = (needle: string) => runs.findIndex((r) => r.includes(needle));
      expect(at("yarn install --immutable")).toBeGreaterThanOrEqual(0);
      expect(at("yarn build")).toBeGreaterThan(at("yarn install --immutable"));
      expect(at("yarn test")).toBeGreaterThan(at("yarn build"));
      expect(runs.some((r) => r.includes("corepack enable"))).toBe(true);
    });

    it("RF-4.F1: los permisos son solo contents: read", () => {
      const workflow = yamlOf(file);
      const all = [workflow.permissions, ...Object.values<any>(workflow.jobs).map((j) => j.permissions)].filter(Boolean);
      expect(all.length).toBeGreaterThan(0);
      for (const permissions of all) expect(permissions).toEqual({ contents: "read" });
    });

    it("RF-4.S1: cada acción usada está fijada por el SHA de un commit", () => {
      const uses = usesOf(file);
      expect(uses.length).toBeGreaterThan(0);
      for (const line of uses) expect(line).toMatch(SHA);
    });
  });

  describe("release", () => {
    const file = ".github/workflows/release-please.yml";
    const config = (): any => JSON.parse(load("release-please-config.json"));
    const manifest = (): any => JSON.parse(load(".release-please-manifest.json"));

    it("RF-5.H1: se activa con push a main y usa release-please", () => {
      expect(existsSync(path.join(root, file))).toBe(true);
      const workflow = yamlOf(file);
      expect(triggers(workflow).push.branches).toContain("main");
      expect(stepsOf(workflow).some((s) => String(s.uses ?? "").startsWith("googleapis/release-please-action@"))).toBe(true);
    });

    it("RF-5.E1: la configuración es de tipo node, sin componente en el tag", () => {
      const pkg = config().packages["."];
      expect(pkg["release-type"]).toBe("node");
      expect(pkg["include-component-in-tag"]).not.toBe(true);
    });

    it("RF-5.F1: la versión del manifiesto es la de package.json", () => {
      const version = JSON.parse(load("package.json")).version;
      expect(manifest()["."]).toBe(version);
    });

    it("RF-5.S1: no usa secretos del repositorio, los permisos son mínimos y las acciones van por SHA", () => {
      const text = load(file);
      expect(text).not.toMatch(/secrets\./);
      const workflow = yamlOf(file);
      const permissions = workflow.permissions ?? Object.values<any>(workflow.jobs)[0].permissions;
      expect(permissions).toEqual({ contents: "write", "pull-requests": "write" });
      for (const line of usesOf(file)) expect(line).toMatch(SHA);
    });

    it("RF-6.H1: el tag resultante es vX.Y.Z", () => {
      const pkg = config().packages["."];
      expect(pkg["include-component-in-tag"]).toBe(false);
      expect(pkg["include-v-in-tag"]).not.toBe(false);
    });

    it("RF-6.E1: el changelog se escribe en CHANGELOG.md", () => {
      expect(config().packages["."]["changelog-path"]).toBe("CHANGELOG.md");
    });

    it("RF-6.F1: ningún nivel de la configuración activa el componente en el tag", () => {
      expect(load("release-please-config.json")).not.toMatch(/"include-component-in-tag"\s*:\s*true/);
    });
  });
});
