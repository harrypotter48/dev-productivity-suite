// 013-plantillas-minimas: RF-15 — the destination is never touched unless it is missing or empty (INV-1).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Project, type ProjectConfig } from "../../domain/entities/Project";
import { Template, type TemplateMetadata } from "../../domain/entities/Template";

import { FileSystemProjectGenerator } from "./FileSystemProjectGenerator";

const off = { enabled: false };
const config: ProjectConfig = {
  projectName: "demo",
  template: "demo",
  sections: { cicd: off, linting: off, testing: off, git: { init: false }, deploy: off },
};

describe("013-plantillas-minimas destination", () => {
  let base: string;
  let template: Template;

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-013-"));
    const files = path.join(base, "template");
    fs.mkdirSync(files);
    fs.writeFileSync(path.join(files, "package.json"), '{"name":"x"}');
    template = new Template("demo", {} as TemplateMetadata, files);
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  const generate = (target: string) =>
    new FileSystemProjectGenerator().generate(new Project(config, target), template, []);

  it("RF-15.H1: an empty folder receives the project", async () => {
    const target = path.join(base, "empty");
    fs.mkdirSync(target);
    await generate(target);
    expect(fs.existsSync(path.join(target, "package.json"))).toBe(true);
  });

  it("RF-15.E1: a folder with one hidden file is left intact", async () => {
    const target = path.join(base, "hidden");
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, ".keep"), "mine");
    await expect(generate(target)).rejects.toThrow();
    expect(fs.readdirSync(target)).toEqual([".keep"]);
  });

  it("RF-15.F1: a destination that is a file is left intact", async () => {
    const target = path.join(base, "file");
    fs.writeFileSync(target, "mine");
    await expect(generate(target)).rejects.toThrow();
    expect(fs.readFileSync(target, "utf8")).toBe("mine");
  });

  it("RF-15.S1: a symlink destination is rejected and what it points to is untouched", async () => {
    const real = path.join(base, "real");
    fs.mkdirSync(real);
    const target = path.join(base, "link");
    fs.symlinkSync(real, target);
    await expect(generate(target)).rejects.toThrow();
    expect(fs.readdirSync(real)).toEqual([]);
  });
});
