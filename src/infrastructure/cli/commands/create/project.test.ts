// 013-plantillas-minimas: questions, messages and `validate`.
import { jest } from "@jest/globals";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Command } from "commander";
import prompts from "prompts";

import type { ProjectCreationPorts } from "../../../../application/mutations/create-project";
import { FileSystemProjectGenerator } from "../../../fs/FileSystemProjectGenerator";
import { ConfigValidator } from "../../../config/ConfigValidator";
import { FileSystemAddonRepository } from "../../../templates/FileSystemAddonRepository";
import { FileSystemTemplateRepository } from "../../../templates/FileSystemTemplateRepository";
import { InteractiveConfigService } from "../../InteractiveConfigService";

import { registerCreateCommands } from "./project";

const repo = path.resolve(process.cwd());
const validator = new ConfigValidator();
const ports: ProjectCreationPorts = {
  templates: new FileSystemTemplateRepository(path.join(repo, "templates")),
  addons: new FileSystemAddonRepository(path.join(repo, "addons")),
  generator: new FileSystemProjectGenerator(),
  git: { isInsideRepository: async () => false, init: async () => {}, discard: async () => {} },
  schemaErrors: async config => (validator.validate(config) ? [] : validator.getValidationErrors()),
};

describe("013-plantillas-minimas cli", () => {
  let base: string;
  let output: string[];

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-013-cli-"));
    output = [];
    jest.spyOn(console, "log").mockImplementation((...args: unknown[]) => void output.push(args.join(" ")));
  });
  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(base, { recursive: true, force: true });
  });

  const cli = async (...args: string[]) => {
    const program = new Command().exitOverride();
    registerCreateCommands(program, ports, new InteractiveConfigService());
    await program.parseAsync(args, { from: "user" });
  };
  const config = (value: unknown) => {
    const file = path.join(base, "c.json");
    fs.writeFileSync(file, JSON.stringify(value));
    return file;
  };

  it("RF-8.H1, RF-24.H1: accepting the proposed answers turns everything on", async () => {
    const target = path.join(base, "tienda");
    // `undefined` takes the proposed answer of each question.
    prompts.inject(new Array(8).fill(undefined));
    await cli("create", "project", target, "--template", "next");
    const yaml = fs.readFileSync(path.join(target, ".devbooster/config.yaml"), "utf8");
    expect(yaml).toContain("devbooster:next");
    expect(fs.existsSync(path.join(target, "jest.config.mjs"))).toBe(true);
    expect(output.join("\n")).toContain("yarn install");
  });

  it("RF-8.F1, RF-24.F1: cancelling a question writes nothing", async () => {
    const target = path.join(base, "tienda");
    prompts.inject([true, true, true, true, new Error("cancel")]);
    await expect(cli("create", "project", target, "--template", "next")).rejects.toThrow(/cancelada/);
    expect(fs.existsSync(target)).toBe(false);
  });

  it("RF-11.H1, RF-11.F1: a retired option writes nothing and is named, also in validate", async () => {
    const file = config({ template: "next", sections: { deploy: { enabled: true }, cicd: { enabled: true } } });
    const target = path.join(base, "p");
    await expect(cli("create", "project", target, "-c", file, "-y")).rejects.toThrow(/cicd.*deploy|deploy.*cicd/);
    expect(fs.existsSync(target)).toBe(false);
    await expect(cli("validate", file)).rejects.toThrow("deploy");
  });

  it("RF-11.S1: an unknown key is named", async () => {
    await expect(cli("validate", config({ template: "next", docker: true }))).rejects.toThrow("docker");
  });

  it("RF-2.H1: an old template name in the flag says the new one", async () => {
    await expect(cli("create", "project", path.join(base, "p"), "--template", "react-next")).rejects.toThrow("'next'");
  });

  it("RF-12.F1: no argument and no name is an error", async () => {
    await expect(cli("create", "project", "-c", config({ template: "next" }), "-y")).rejects.toThrow(/requerido/);
  });

  it("RF-14.S1: a path in the name of the file is not a destination", async () => {
    const file = config({ template: "next", projectName: "../escape" });
    await expect(cli("create", "project", "-c", file, "-y")).rejects.toThrow("no válido");
    expect(fs.existsSync(path.resolve("../escape"))).toBe(false);
  });

  it.each(["SIGINT", "SIGTERM"] as const)("RF-20.H1: %s while writing leaves nothing", async signal => {
    const target = path.join(base, "p");
    const generate = ports.generator.generate.bind(ports.generator);
    jest.spyOn(ports.generator, "generate").mockImplementation(async (...args) => {
      const undo = await generate(...args);
      process.emit(signal);
      return undo;
    });
    await expect(cli("create", "project", target, "-c", config({ template: "next" }), "-y")).rejects.toThrow(/interrump/i);
    expect(fs.existsSync(target)).toBe(false);
    expect(process.listenerCount(signal)).toBe(0);
  });

  it("RF-1.F1, RF-1.S1: an unknown or path-like template writes nothing", async () => {
    for (const template of ["angular", "../x"]) {
      const target = path.join(base, "p");
      await expect(cli("create", "project", target, "-c", config({ template }), "-y")).rejects.toThrow("not found");
      expect(fs.existsSync(target)).toBe(false);
    }
  });
});
