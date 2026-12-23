import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { locateVault } from "./vault-location.js";

const THREE_WAYS = /(?=[\s\S]*--vault)(?=[\s\S]*DEVBOOSTER_VAULT)(?=[\s\S]*brain\.yaml)/;

let tmp: string;
let home: string;

function makeVault(name: string): string {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, ".obsidian"), { recursive: true });
  return dir;
}

function userConfig(text: string): void {
  const dir = path.join(home, ".config", "devbooster");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "brain.yaml"), text);
}

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-loc-")));
  home = path.join(tmp, "home");
  fs.mkdirSync(home);
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("012-brain locateVault", () => {
  it("RF-1.H1: --vault wins over the environment and the user config", async () => {
    const flag = makeVault("flag");
    userConfig(`vault: ${makeVault("config")}\n`);
    await expect(
      locateVault({ flag, env: makeVault("env"), homeDir: home })
    ).resolves.toBe(flag);
  });

  it("RF-1.H1 (entorno): the environment wins over the user config", async () => {
    const env = makeVault("env");
    userConfig(`vault: ${makeVault("config")}\n`);
    await expect(locateVault({ env, homeDir: home })).resolves.toBe(env);
  });

  it("RF-1.E1: with only the user config, it is used", async () => {
    const config = makeVault("config");
    userConfig(`vault: ${config}\n`);
    await expect(locateVault({ homeDir: home })).resolves.toBe(config);
  });

  it("RF-1.F1: an invalid --vault does not fall back to the environment", async () => {
    await expect(
      locateVault({ flag: path.join(tmp, "nada"), env: makeVault("env"), homeDir: home })
    ).rejects.toThrow(THREE_WAYS);
  });

  it("RF-1.S1: a vault declared by the current repository is ignored", async () => {
    const other = makeVault("declarado");
    const repo = path.join(tmp, "repo");
    fs.mkdirSync(path.join(repo, ".devbooster"), { recursive: true });
    for (const file of [".devbooster/brain.yaml", ".devbooster/config.yaml", "brain.yaml"]) {
      fs.writeFileSync(path.join(repo, file), `vault: ${other}\n`);
    }
    const cwd = process.cwd();
    process.chdir(repo);
    try {
      await expect(locateVault({ homeDir: home })).rejects.toThrow(THREE_WAYS);
    } finally {
      process.chdir(cwd);
    }
  });

  it("RF-2.E1: a file, a relative path or a folder without .obsidian is rejected", async () => {
    const file = path.join(tmp, "nota.md");
    fs.writeFileSync(file, "x");
    const plain = path.join(tmp, "plano");
    fs.mkdirSync(plain);
    const relative = path.relative(process.cwd(), makeVault("v"));
    for (const flag of [file, relative, plain]) {
      await expect(locateVault({ flag, homeDir: home })).rejects.toThrow(THREE_WAYS);
    }
  });

  it("RF-2.E2: an invalid environment does not fall back to the user config", async () => {
    userConfig(`vault: ${makeVault("config")}\n`);
    await expect(
      locateVault({ env: path.join(tmp, "nada"), homeDir: home })
    ).rejects.toThrow(THREE_WAYS);
  });

  it("RF-2.F1: without any source the error names the three ways", async () => {
    await expect(locateVault({ homeDir: home })).rejects.toThrow(THREE_WAYS);
  });

  it.each([
    ["not YAML", "vault: [\n"],
    ["an empty value", 'vault: ""\n'],
    ["a non-text value", "vault: 3\n"],
    ["no vault key", "otra: x\n"],
  ])("RF-2.F2: a user config with %s is rejected", async (_name, text) => {
    userConfig(text);
    await expect(locateVault({ homeDir: home })).rejects.toThrow(THREE_WAYS);
  });

  it("RF-2.S1: a folder inside a vault is never a root", async () => {
    const root = makeVault("v");
    for (const sub of ["personal", "productos/trabajo"]) {
      const dir = path.join(root, sub);
      fs.mkdirSync(dir, { recursive: true });
      await expect(locateVault({ flag: dir, homeDir: home })).rejects.toThrow(THREE_WAYS);
      fs.mkdirSync(path.join(dir, ".obsidian"));
      await expect(locateVault({ flag: dir, homeDir: home })).rejects.toThrow(THREE_WAYS);
      const alias = path.join(tmp, `alias-${path.basename(sub)}`);
      fs.symlinkSync(dir, alias);
      await expect(locateVault({ flag: alias, homeDir: home })).rejects.toThrow(THREE_WAYS);
    }
  });

  it("RF-23.E1 (raíz): a root that is a link works", async () => {
    const real = makeVault("real");
    const alias = path.join(tmp, "alias");
    fs.symlinkSync(real, alias);
    await expect(locateVault({ flag: alias, homeDir: home })).resolves.toBe(real);
  });

  it("RF-5.F1 (config): extra keys in the user config do not stop or widen the location", async () => {
    const config = makeVault("config");
    userConfig(`vault: ${config}\nincludePersonal: true\n`);
    await expect(locateVault({ homeDir: home })).resolves.toBe(config);
  });
});
