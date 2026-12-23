import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { searchNotes } from "../../../../application/queries/brain-search.js";
import type { VaultSource } from "../../../../domain/ports/VaultSource.js";
import { FileSystemVault } from "../../../brain/FileSystemVault.js";
import { parseYaml } from "../../../brain/yaml-document.js";
import { executeBrain } from "./brain.js";

let tmp: string;
let root: string;
let locked: string[];

function write(file: string, text: string): void {
  const full = path.join(root, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
}

function lock(file: string): void {
  const full = path.join(root, file);
  fs.chmodSync(full, 0o000);
  locked.push(full);
}

async function run(args: string[], vault?: VaultSource) {
  let out = "";
  let err = "";
  const code = await executeBrain([...args, "--vault", root], {
    stdout: text => (out += text),
    stderr: text => (err += text),
    env: {},
    homeDir: path.join(tmp, "home"),
    vault,
  });
  return { code, out, err };
}

const note = (title: string, front = "", rest = "> conclusión\n") =>
  `---\ntipo: conocimiento\nestado: vigente\n${front}---\n# ${title}\n\n${rest}`;
const obsolete = (value: string) =>
  `---\ntipo: decision\nestado: obsoleto\nreemplazada_por: ${value}\n---\n# vieja\n`;

beforeEach(() => {
  locked = [];
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-review-")));
  root = path.join(tmp, "vault");
  fs.mkdirSync(path.join(root, ".obsidian"), { recursive: true });
});

afterEach(() => {
  for (const full of locked) fs.chmodSync(full, 0o700);
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("012-brain review corrections", () => {
  it("RF-4.S1 (read): read says that products were not consulted", async () => {
    write("a.md", note("a"));
    expect((await run(["read", "a"])).out).toContain("productos no consultados");
    expect((await run(["read", "no-hay"])).err).toContain("productos no consultados");
    const json = JSON.parse((await run(["read", "a", "--format", "json"])).out);
    expect(json.notices).toEqual(["sin --scope: productos no consultados"]);
    expect((await run(["read", "a", "--scope", "trabajo"])).out).not.toContain("no consultados");
  });

  it("RF-14.E1: longer fences and inline code do not break the sections", async () => {
    write("a.md", note("a", "", "````md\n```\n## Falso\n```\n````\n"));
    expect((await run(["read", "a", "--section", "falso"])).code).toBe(1);
    write("b.md", note("b", "", "```npm test``` corre los tests\n\n## Cuándo aplica\nsiempre-visible\n"));
    expect((await run(["read", "b"])).out).toContain("siempre-visible");
  });

  it("RF-21.F1: words outside the quotes are not dropped silently", async () => {
    write("a.md", note("a"));
    const { code, out } = await run(["search", "build", "promote"]);
    expect([code, out]).toEqual([2, ""]);
  });

  it("RF-17.H1: an unquoted wikilink names the successor", async () => {
    write("vieja.md", obsolete("[[nueva]]"));
    write("nueva.md", note("nueva"));
    expect((await run(["read", "vieja"])).out).toContain("Sucesora: nueva");
  });

  it("RF-17.F1: a declared successor that cannot be used is still said", async () => {
    write("vieja.md", obsolete("[uno, dos]"));
    expect((await run(["read", "vieja"])).out).toContain("sucesora no disponible");
  });

  it("RF-17.H1 (almohadilla): a plain title keeps its # sign", async () => {
    write("vieja.md", obsolete('"C# moderno"'));
    write("cs.md", note("C# moderno"));
    expect((await run(["read", "vieja"])).out).toContain("Sucesora: C# moderno");
  });

  it("RF-22.E1: an unreadable note asked by name or under a locked folder says why", async () => {
    write("grande.md", "x".repeat(2 * 1024 * 1024 + 1));
    write("cerrada/b.md", note("b"));
    lock("cerrada");
    for (const ref of ["grande", "cerrada/b.md"]) {
      const { code, err } = await run(["read", ref]);
      expect(code).toBe(1);
      expect(err).toContain("no se pudo leer");
    }
  });

  it("RF-8.E1: repeating --tags requires every tag", async () => {
    write("a.md", note("a", "tags: [ci]\n"));
    write("b.md", note("b", "tags: [ci, aws]\n"));
    const { out } = await run(["search", "conclusion", "--tags", "aws", "--tags", "ci"]);
    expect(out).toContain("b ·");
    expect(out).not.toContain("a ·");
  });

  it("RF-18.F1: spaces after the frontmatter marks keep the metadata", async () => {
    write("a.md", "--- \ntipo: conocimiento\n--- \n# a\n\n> conclusión\n");
    expect((await run(["search", "conclusion"])).out).toContain("a · conocimiento");
  });

  it("RF-7.H1: the lead is the quote after the title, whatever precedes it", async () => {
    write("a.md", "> aviso previo\n\n# a\n\n> la buena\n");
    expect((await run(["read", "a"])).out).toContain("Conclusión: la buena");
  });

  it("RF-18.S1: a huge frontmatter is not parsed and does not stall the query", async () => {
    const keys = Array.from({ length: 30_000 }, (_, i) => `k${i}: 1`).join("\n");
    write("a.md", `---\n${keys}\n---\n# a\n\neco\n`);
    const started = Date.now();
    const { out } = await run(["search", "eco"]);
    expect(out).toContain("a · sin metadatos");
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("RF-6.S2: a long run of combining marks does not stall the query", async () => {
    write("a.md", `# a\n\neco x${"\u0301\u0323".repeat(100_000)}\n`);
    const started = Date.now();
    expect((await run(["search", "eco"])).code).toBe(0);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("RF-2.S1 (error): a root that cannot be listed is exit 2 without its path", async () => {
    const broken: VaultSource = {
      list: async () => {
        throw Object.assign(new Error(`EPERM: scandir '${root}'`), { code: "EPERM" });
      },
      read: async () => "",
    };
    const { code, out, err } = await run(["search", "eco"], broken);
    expect([code, out]).toEqual([2, ""]);
    expect(err).toContain("EPERM");
    expect(err).not.toContain(root);
  });

  it("RF-5.S1 (referencia): a title that looks like an option is named by path", async () => {
    write("a.md", note("--include-personal"));
    const { out } = await run(["search", "conclusion"]);
    expect(out).toContain("a.md ·");
    expect(out).not.toContain("--include-personal ·");
  });

  it("RF-6.S2 (bidi): direction overrides are removed", async () => {
    write("a.md", note("a", "", "> uno\u202e dos\u2066\n"));
    expect((await run(["search", "uno"])).out).not.toMatch(/[\u202a-\u202e\u2066-\u2069]/);
  });

  it("RF-3.S1 RF-4.S1 RF-22.S1: no file or folder out of reach is opened", async () => {
    for (const file of ["a.md", "personal/p.md", "productos/trabajo/t.md", "productos/otro/o.md"]) {
      write(file, note(path.basename(file, ".md")));
    }
    const real = new FileSystemVault();
    const reads: string[] = [];
    const spy: VaultSource = {
      list: (base, access, onUnreadable) => real.list(base, access, onUnreadable),
      read: (base, file) => (reads.push(file), real.read(base, file)),
    };
    await searchNotes({ vault: spy, parseYaml }, root, {
      query: "conclusion",
      access: { includePersonal: false },
    });
    expect(reads).toEqual(["a.md"]);
    for (const folder of ["personal", "productos/trabajo", "productos/otro"]) lock(folder);
    const opened: string[] = [];
    await real.list(root, { includePersonal: false }, folder => opened.push(folder));
    expect(opened).toEqual([]);
  });

  it("RF-5.F1: a repository config cannot switch personal/ on", async () => {
    write("personal/p.md", note("p"));
    const repo = path.join(tmp, "repo");
    fs.mkdirSync(path.join(repo, ".devbooster"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".devbooster", "brain.yaml"), "includePersonal: true\n");
    const cwd = process.cwd();
    process.chdir(repo);
    try {
      expect((await run(["search", "conclusion"])).out).toContain("Sin resultados");
    } finally {
      process.chdir(cwd);
    }
  });
});
