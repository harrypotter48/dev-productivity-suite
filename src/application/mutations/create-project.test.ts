// 013-plantillas-minimas: the use case, with fake ports.
import { Template, type TemplateMetadata } from "../../domain/entities/Template";

import { createProject, readProjectConfig, type ProjectCreationPorts } from "./create-project";

const template = new Template("next", {} as TemplateMetadata, "/x");

function fakes(over: { inside?: boolean; initError?: Error; onInit?: () => void; onGenerate?: () => void } = {}) {
  const calls: string[] = [];
  const ports: ProjectCreationPorts = {
    templates: { findAll: async () => [template], findByName: async () => template },
    addons: { load: async name => ({ name, files: new Map(), scripts: {}, devDependencies: {} }) },
    generator: {
      generate: async () => {
        calls.push("generate");
        over.onGenerate?.();
        return async () => {
          calls.push("undo");
          return [];
        };
      },
    },
    git: {
      isInsideRepository: async () => over.inside ?? false,
      init: async () => {
        calls.push("init");
        over.onInit?.();
        if (over.initError) throw over.initError;
      },
      discard: async () => void calls.push("discard"),
    },
    schemaErrors: async () => [],
  };
  return { ports, calls };
}

const run = async (ports: ProjectCreationPorts, raw: Record<string, unknown> = {}, target = "/tmp/demo", signal?: AbortSignal) =>
  createProject(ports, await readProjectConfig(ports, { template: "next", ...raw }), target, signal);

describe("013-plantillas-minimas create", () => {
  it("RF-12.H1, RF-12.E1: the folder gives the name", async () => {
    expect((await run(fakes().ports, {}, "/a/apps/tienda")).project.name).toBe("tienda");
  });

  it("RF-12.F1: the file alone cannot be read without a template", async () => {
    await expect(readProjectConfig(fakes().ports, {})).rejects.toThrow();
  });

  it("RF-13.H1, RF-13.E1: a different name in the file is warned", async () => {
    const different = await run(fakes().ports, { projectName: "uno" }, "/a/dos");
    expect(different.project.name).toBe("dos");
    expect(different.notices.join()).toContain("uno");
    const same = await run(fakes().ports, { projectName: "dos" }, "/a/dos");
    expect(same.notices.join()).not.toContain("El archivo dice");
  });

  it("RF-14.F1: an invalid folder name writes nothing", async () => {
    const { ports, calls } = fakes();
    await expect(run(ports, {}, "/a/MiApp")).rejects.toThrow("MiApp");
    expect(calls).toEqual([]);
  });

  it("RF-17.H1, RF-17.E1, RF-17.F1: a Git failure keeps the project and says how to finish", async () => {
    const { ports, calls } = fakes({ initError: new Error("sin identidad") });
    const { notices } = await run(ports);
    expect(calls).toEqual(["generate", "init"]);
    expect(notices.join("\n")).toContain("sin identidad");
    expect(notices.join("\n")).toContain("git commit -m");
  });

  it("RF-21.H1, RF-21.E1, RF-27.E1: inside a repository there is no Git", async () => {
    const withGit = fakes({ inside: true });
    const created = await run(withGit.ports);
    expect(withGit.calls).toEqual(["generate"]);
    expect(created.notices.join("\n")).toContain("ya está en un repositorio");
    expect(created.notices.join("\n")).toContain("git add .");
    expect(created.notices.join("\n")).not.toContain("git init");
    const off = { git: { init: false }, checks: { enabled: false } };
    expect((await run(fakes({ inside: true }).ports, { sections: off })).notices).toEqual([]);
  });

  it("RF-27.H1: checks without Git say that check needs Git", async () => {
    const { notices } = await run(fakes().ports, { sections: { git: { init: false } } });
    expect(notices.join("\n")).toContain("devbooster check");
    expect(notices.join("\n")).toContain("git init");
  });

  it("RF-20.H1: an interruption while writing or during Git leaves nothing", async () => {
    for (const phase of ["onGenerate", "onInit"] as const) {
      const controller = new AbortController();
      const { ports, calls } = fakes({ [phase]: () => controller.abort() });
      await expect(run(ports, {}, "/tmp/demo", controller.signal)).rejects.toThrow(/interrump/i);
      expect(calls).toContain("undo");
      expect(calls.includes("discard")).toBe(phase === "onInit");
    }
  });

  it("RF-24.E1: without checks the addon is not loaded", async () => {
    const loaded: string[] = [];
    const { ports } = fakes();
    ports.addons = { load: async name => (loaded.push(name), { name, files: new Map(), scripts: {}, devDependencies: {} }) };
    await run(ports, { sections: { checks: { enabled: false } } });
    expect(loaded).toEqual(["eslint", "prettier", "jest", "typecheck"]);
  });
});
