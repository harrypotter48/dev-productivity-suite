import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Access } from "../../domain/brain/access.js";
import { FileSystemVault } from "./FileSystemVault.js";

const vault = new FileSystemVault();
const COMUN: Access = { includePersonal: false };
const TRABAJO: Access = { scope: "trabajo", includePersonal: false };
const PERSONAL: Access = { scope: "personal", includePersonal: false };

let root: string;
let outside: string;
let locked: string[];

function write(base: string, file: string, text = `# ${file}\n`): void {
  const full = path.join(base, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
}

function link(target: string, at: string): void {
  const full = path.join(root, at);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.symlinkSync(target, full);
}

function lock(file: string): void {
  const full = path.join(root, file);
  fs.chmodSync(full, 0o000);
  locked.push(full);
}

function fingerprint(dir: string): string {
  const hash = createHash("sha256");
  const walk = (current: string): void => {
    for (const name of fs.readdirSync(current).sort()) {
      const full = path.join(current, name);
      const stat = fs.lstatSync(full);
      hash.update(`${path.relative(dir, full)}:${stat.mtimeMs}:${stat.size}\n`);
      if (stat.isDirectory()) walk(full);
      else if (stat.isFile()) hash.update(fs.readFileSync(full));
    }
  };
  walk(dir);
  return hash.digest("hex");
}

beforeEach(() => {
  locked = [];
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-vault-")));
  outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-out-")));
  fs.mkdirSync(path.join(root, ".obsidian"));
  write(root, "knowledge/comun.md");
  write(root, "productos/trabajo/pagos.md");
  write(root, "projects/personal/cli.md");
  write(root, "personal/diario.md");
});

afterEach(() => {
  for (const full of locked) fs.chmodSync(full, 0o700);
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

describe("012-brain FileSystemVault", () => {
  it("RF-23.H1: lists every readable Markdown note, sorted, and nothing else", async () => {
    write(root, "Home.md");
    write(root, "knowledge/adjunto.png", "x");
    write(root, "templates/Decision.md");
    write(root, "AGENTS.md");
    write(root, ".obsidian/nota.md");
    write(root, "knowledge/plano.excalidraw.md");
    await expect(vault.list(root, COMUN)).resolves.toEqual([
      "Home.md",
      "knowledge/comun.md",
    ]);
  });

  it("RF-3.H1 (lista): each scope lists its own product only", async () => {
    await expect(vault.list(root, TRABAJO)).resolves.toEqual([
      "knowledge/comun.md",
      "productos/trabajo/pagos.md",
    ]);
    await expect(vault.list(root, PERSONAL)).resolves.toEqual([
      "knowledge/comun.md",
      "projects/personal/cli.md",
    ]);
  });

  it("RF-3.S3 RF-5.H1 (lista): personal/ appears only with include-personal", async () => {
    await expect(vault.list(root, PERSONAL)).resolves.not.toContain("personal/diario.md");
    await expect(
      vault.list(root, { scope: "personal", includePersonal: true })
    ).resolves.toContain("personal/diario.md");
  });

  it("RF-3.S1 RF-4.S1 RF-22.S1 (lista): folders out of reach are never opened", async () => {
    write(root, "productos/otro/x.md");
    lock("personal");
    lock("productos/trabajo");
    lock("productos/otro");
    await expect(vault.list(root, COMUN)).resolves.toEqual(["knowledge/comun.md"]);
  });

  it("RF-5.S1: links into personal/ or outside the vault are neither followed nor named", async () => {
    write(outside, "ajena.md", "secreto");
    link(path.join(root, "personal/diario.md"), "knowledge/a-diario.md");
    link(path.join(root, "personal"), "knowledge/a-personal");
    link(outside, "knowledge/afuera");
    await expect(vault.list(root, COMUN)).resolves.toEqual(["knowledge/comun.md"]);
    await expect(vault.read(root, "knowledge/a-diario.md")).rejects.toThrow();
    await expect(vault.read(root, "knowledge/a-personal/diario.md")).rejects.toThrow();
    await expect(vault.read(root, "knowledge/afuera/ajena.md")).rejects.toThrow();
  });

  it("RF-5.S2: links from a product into personal/ or another product are not followed", async () => {
    link(path.join(root, "personal/diario.md"), "productos/trabajo/diario.md");
    link(path.join(root, "projects/personal"), "productos/trabajo/ajeno");
    await expect(vault.list(root, TRABAJO)).resolves.toEqual([
      "knowledge/comun.md",
      "productos/trabajo/pagos.md",
    ]);
    await expect(vault.read(root, "productos/trabajo/diario.md")).rejects.toThrow();
    await expect(vault.read(root, "productos/trabajo/ajeno/cli.md")).rejects.toThrow();
  });

  it("RF-23.E1: a link to a common note does not list it twice", async () => {
    link(path.join(root, "knowledge/comun.md"), "atajo.md");
    await expect(vault.list(root, COMUN)).resolves.toEqual(["knowledge/comun.md"]);
  });

  it("RF-23.F1: a broken link is ignored without error", async () => {
    link(path.join(root, "no-existe.md"), "knowledge/rota.md");
    await expect(vault.list(root, COMUN)).resolves.toEqual(["knowledge/comun.md"]);
  });

  it("RF-23.S1: a link to an excluded folder cannot be read through", async () => {
    write(root, "templates/Decision.md");
    link(path.join(root, "templates"), "knowledge/plantillas");
    await expect(vault.read(root, "knowledge/plantillas/Decision.md")).rejects.toThrow();
  });

  it("RF-22.H1: a readable note is returned as written", async () => {
    await expect(vault.read(root, "knowledge/comun.md")).resolves.toBe("# knowledge/comun.md\n");
  });

  it("RF-22.E1: a note over 2 MiB is rejected with the cause", async () => {
    write(root, "knowledge/grande.md", "a".repeat(2 * 1024 * 1024 + 1));
    await expect(vault.read(root, "knowledge/grande.md")).rejects.toThrow(/tamaño/);
  });

  it("RF-22.F1: a note without read permission is listed and rejected on read", async () => {
    write(root, "knowledge/cerrada.md");
    lock("knowledge/cerrada.md");
    await expect(vault.list(root, COMUN)).resolves.toEqual([
      "knowledge/cerrada.md",
      "knowledge/comun.md",
    ]);
    await expect(vault.read(root, "knowledge/cerrada.md")).rejects.toThrow();
  });

  it("RF-23.H1 (INV-1): listing and reading leave the vault untouched", async () => {
    const before = fingerprint(root);
    await expect(vault.list(root, COMUN)).resolves.toEqual(["knowledge/comun.md"]);
    await vault.read(root, "knowledge/comun.md");
    expect(fingerprint(root)).toBe(before);
  });
});
