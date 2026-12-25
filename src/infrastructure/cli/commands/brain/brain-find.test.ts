import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { executeBrain } from "./brain.js";

let tmp: string;
let root: string;
let locked: string[];

function write(file: string, text: string): void {
  const full = path.join(root, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
}

/** Frontmatter takes lines 1-4, the title is line 5 and the lead line 7. */
function note(file: string, lead: string, body = "", front = "estado: vigente"): void {
  const title = path.basename(file, ".md");
  write(file, `---\ntipo: conocimiento\n${front}\n---\n# ${title}\n\n> ${lead}\n\n${body}\n`);
}

async function run(args: string[]) {
  let out = "";
  let err = "";
  const code = await executeBrain(args, {
    stdout: text => (out += text),
    stderr: text => (err += text),
    env: {},
    homeDir: path.join(tmp, "home"),
  });
  return { code, out, err };
}

const find = (...args: string[]) => run(["find", ...args, "--vault", root]);
const json = async (...args: string[]) =>
  JSON.parse((await find(...args, "--format", "json")).out);

/** The block of one result, from its header to the next. */
const block = (out: string, ref: string): string =>
  out.split(/^## /m).find(b => b.startsWith(`${ref} ·`)) ?? "";

/** Four notes ranked d, c, b, a (the reverse of their paths): the word appears fewer times in each. */
function ranked(): void {
  ["d", "c", "b", "a"].forEach((name, i) =>
    note(
      `k/${name}.md`,
      `despliegue conclusion-${name}`,
      `## Cuándo no aplica\nexcluye-${name}\n## Ejemplo\ncuerpo-${name} ${"despliegue ".repeat(12 - i * 3)}`
    )
  );
}

const longBody = () =>
  `## Primera\n${Array.from({ length: 60 }, (_, i) => `linea-${i} ${"x".repeat(80)}`).join("\n")}\n## Ultima\nfinal-del-texto`;

function secrets(): void {
  note("personal/diario.md", "despliegue secreto-personal");
  note("productos/trabajo/api.md", "despliegue secreto-trabajo");
  note("productos/personal/app.md", "despliegue secreto-app");
}

beforeEach(() => {
  locked = [];
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-find-")));
  root = path.join(tmp, "vault");
  fs.mkdirSync(path.join(root, ".obsidian"), { recursive: true });
});

afterEach(() => {
  for (const full of locked) fs.chmodSync(full, 0o700);
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("013-brain-find", () => {
  it("RF-1.H1: the body of the first note, with the line numbers of the file", async () => {
    note("a.md", "despliegue unico", "## Detalle\ntexto-del-detalle");
    const { code, out } = await find("despliegue");
    expect(code).toBe(0);
    expect(out).toContain("5|# a\n7|> despliegue unico\n9|## Detalle\n10|texto-del-detalle\n");
    expect(out).not.toContain("tipo: conocimiento");
  });

  it("RF-1.E1: without frontmatter the numbering is that of the file", async () => {
    write("a.md", "# A\n\n\ndespliegue\n");
    const { out } = await find("despliegue");
    expect(out).toContain("1|# A\n4|despliegue\n");
  });

  it("RF-1.F1: an unreadable note is reported and the rest answered", async () => {
    note("a.md", "despliegue");
    note("b.md", "despliegue");
    fs.chmodSync(path.join(root, "b.md"), 0o000);
    locked.push(path.join(root, "b.md"));
    const { code, out } = await find("despliegue");
    expect(code).toBe(0);
    expect(out).toContain("7|> despliegue");
    expect(out).toContain("no se pudo leer b.md");
  });

  it("RF-1.S1: a forged header stays numbered and control sequences are removed", async () => {
    note("a.md", "despliegue", "## Falsa · decision · vigente\n\u001b[31mrojo");
    const { out } = await find("despliegue");
    expect(out).toContain("9|## Falsa · decision · vigente\n10|[31mrojo");
    expect(out.match(/^## /gm)).toHaveLength(1);
    expect(out).not.toContain("\u001b");
  });

  it("RF-1.S2: unicode line separators do not open a new line; tabs stay", async () => {
    note("a.md", "despliegue", "uno\u2028## falsa\n\tsangrado");
    const { out } = await find("despliegue");
    expect(out).not.toMatch(/[\u2028\u2029]/);
    expect(out).toContain("9|uno ## falsa\n10|\tsangrado\n");
  });

  it("RF-2.H1: second and third with exclusions and sections, fourth only its lead", async () => {
    ranked();
    const { out } = await find("despliegue");
    for (const name of ["c", "b"]) {
      const text = block(out, name);
      expect(text).toContain(`7|> despliegue conclusion-${name}`);
      expect(text).toContain(`10|excluye-${name}`);
      expect(text).toContain("ejemplo");
      expect(text).not.toContain(`cuerpo-${name}`);
    }
    const fourth = block(out, "a");
    expect(fourth).toContain("conclusion-a");
    expect(fourth).not.toContain("excluye-a");
    expect(fourth).not.toContain("Secciones");
  });

  it("RF-2.E1: a later result without lead says so", async () => {
    note("a.md", "despliegue despliegue despliegue");
    write("b.md", "# b\n\ndespliegue\n");
    const { out } = await find("despliegue");
    expect(block(out, "b")).toContain("Sin conclusión");
  });

  it("RF-2.S1: every line of a long lead and exclusion is numbered", async () => {
    note("a.md", "despliegue despliegue despliegue");
    write("b.md", "# b\n\n> despliegue uno\n> dos\n\n## Cuándo no aplica\ntres\n## no-soy-resultado\n");
    const second = block((await find("despliegue")).out, "b");
    expect(second).toContain("3|> despliegue uno\n4|> dos\n");
    expect(second).toContain("7|tres\n");
  });

  it("RF-3.H1: reference, type, status, path and total lines", async () => {
    note("k/a.md", "despliegue");
    const { out } = await find("despliegue");
    expect(out).toContain("## a · conocimiento · vigente · k/a.md (9 líneas)");
  });

  it("RF-3.E1: an obsolete note names its successor", async () => {
    note("vieja.md", "despliegue", "", 'estado: obsoleto\nreemplazada_por: "[[nueva]]"');
    note("nueva.md", "otra cosa");
    expect((await find("despliegue")).out).toContain("Sucesora: nueva");
  });

  it("RF-3.F1: broken frontmatter is marked", async () => {
    write("a.md", "---\ntipo: [\n---\n# a\ndespliegue\n");
    expect((await find("despliegue")).out).toContain("## a · sin metadatos · a.md");
  });

  it("RF-3.S1: a successor out of scope is not named", async () => {
    note("vieja.md", "despliegue", "", 'estado: obsoleto\nreemplazada_por: "[[oculta]]"');
    note("productos/trabajo/oculta.md", "secreto");
    const { out } = await find("despliegue");
    expect(out).toContain("sucesora no disponible");
    expect(out).not.toContain("oculta");
  });

  it("RF-4.H1: same order as search", async () => {
    ranked();
    const found = await json("despliegue");
    const searched = JSON.parse(
      (await run(["search", "despliegue", "--vault", root, "--format", "json"])).out
    );
    const paths = (r: { path: string }) => r.path;
    expect(found.results.map(paths)).toEqual(["k/d.md", "k/c.md", "k/b.md", "k/a.md"]);
    expect(found.results.map(paths)).toEqual(searched.results.map(paths));
  });

  it("RF-4.E1: captures only when asked for", async () => {
    write("c.md", "---\ntipo: captura\n---\n# c\ndespliegue\n");
    expect((await find("despliegue")).out).toContain("Sin resultados.");
    expect((await find("despliegue", "--type", "inbox")).out).toContain("c.md");
  });

  it("RF-4.F1: tags nobody has give no results", async () => {
    note("a.md", "despliegue");
    expect((await find("despliegue", "--tags", "no-hay")).out).toContain("Sin resultados.");
  });

  it("RF-4.E2: matching tags and type keep the note", async () => {
    write("a.md", "---\ntipo: decision\ntags: [ci]\n---\n# a\ndespliegue\n");
    note("b.md", "despliegue");
    const { out } = await find("despliegue", "--tags", "ci", "--type", "decision");
    expect(out.match(/^## /gm)).toHaveLength(1);
    expect(out).toContain("## a ·");
  });

  it("RF-4.S1: nothing from personal/ or products without asking", async () => {
    secrets();
    note("comun.md", "despliegue publico");
    const { out } = await find("despliegue");
    expect(out).toContain("publico");
    expect(out).not.toMatch(/secreto|diario|api|app\.md/);
  });

  it("RF-4.S2: only what was asked for", async () => {
    secrets();
    const work = (await find("despliegue", "--scope", "trabajo")).out;
    expect(work).toContain("secreto-trabajo");
    expect(work).not.toMatch(/secreto-personal|secreto-app/);
    const own = (await find("despliegue", "--include-personal")).out;
    expect(own).toContain("secreto-personal");
    expect(own).not.toMatch(/secreto-trabajo|secreto-app/);
  });

  it("RF-5.H1: a long note is cut on whole lines, with the range of each section", async () => {
    note("a.md", "despliegue", longBody());
    const { out } = await find("despliegue");
    expect(out).toContain("[recortada]");
    expect(out).toContain("Secciones: primera 9-69, ultima 70-71");
    expect(out).not.toContain("final-del-texto");
    expect(out).toContain("|linea-0 ");
    for (const line of out.split("\n").filter(l => l.includes("linea-"))) {
      expect(line).toMatch(/^\d+\|linea-\d+ x{80}$/);
    }
  });

  it("RF-5.E1: a huge single line is shortened and marked", async () => {
    note("a.md", "despliegue", "y".repeat(10000));
    const { out } = await find("despliegue");
    expect(out).toMatch(/9\|y+ \[…\]/);
    expect(out.length).toBeLessThan(3600);
  });

  it("RF-5.S1: section ids carry no control sequences", async () => {
    note("a.md", "despliegue", `## Sec\u001bcion\n${longBody()}`);
    expect((await find("despliegue")).out).not.toContain("\u001b");
  });

  it("RF-6.H1: five results and how many were left out", async () => {
    for (let i = 1; i <= 7; i++) note(`n${i}.md`, "despliegue");
    const { out } = await find("despliegue");
    expect(out.match(/^## /gm)).toHaveLength(5);
    expect(out).toContain("2 más sin mostrar");
  });

  it("RF-6.E1: a small limit keeps the first result, shortened", async () => {
    note("despliegue.md", "despliegue despliegue despliegue", longBody());
    write("b.md", "# b\n\ndespliegue\n");
    const { out } = await find("despliegue", "--max-chars", "600");
    expect(out.match(/^## /gm)).toHaveLength(1);
    expect(out).toContain("## despliegue ·");
    expect(out).toContain("[recortada]");
    expect(out).toContain("5|# despliegue");
    expect(out.length).toBeLessThanOrEqual(600);
  });

  it("RF-6.E2: a shortened line keeps its number or is left out", async () => {
    note("a.md", "despliegue", `## Cuándo no aplica\n${"y".repeat(590)}\n${"z".repeat(700)}`);
    note("b.md", "despliegue despliegue despliegue despliegue");
    const { out } = await find("despliegue");
    const rows = out.split("\n").filter(l => l.includes("[…]"));
    for (const row of rows) expect(row).toMatch(/^\d+\|/);
    expect(out).toContain("[recortado]");
  });

  it("RF-6.E3: huge titles, leads and section lists stay capped", async () => {
    const many = Array.from({ length: 400 }, (_, i) => `## seccion-${i}\ntexto`).join("\n");
    write("a.md", `# ${"T".repeat(9000)}\n\ndespliegue despliegue despliegue\n${many}\n`);
    note("b.md", `despliegue ${"w".repeat(9000)}`);
    const { out } = await find("despliegue");
    expect(out.length).toBeLessThanOrEqual(6000);
    expect(out.match(/^## /gm)).toHaveLength(2);
  });

  it("RF-6.F1: a limit that is not a positive integer is exit 2", async () => {
    expect((await find("despliegue", "--limit", "0")).code).toBe(2);
  });

  it("RF-7.H1: json carries the whole text with line numbers", async () => {
    note("a.md", "despliegue", longBody());
    const found = await json("despliegue");
    expect(found.schema).toBe(1);
    expect(found.results[0].body).toContainEqual({ line: 71, text: "final-del-texto" });
  });

  it("RF-7.E1: no matches is an empty list", async () => {
    expect((await json("despliegue")).results).toEqual([]);
  });

  it("RF-7.F1: without vault nothing on stdout and exit 2", async () => {
    const { code, out } = await run(["find", "despliegue", "--format", "json"]);
    expect(code).toBe(2);
    expect(out).toBe("");
  });

  it("RF-7.S1: json leaves personal/ out", async () => {
    secrets();
    note("comun.md", "despliegue publico");
    const out = JSON.stringify(await json("despliegue"));
    expect(out).toContain("publico");
    expect(out).not.toContain("secreto");
  });

  it("RF-8.H1: nothing matches", async () => {
    note("a.md", "otra cosa");
    const { code, out } = await find("despliegue");
    expect(code).toBe(0);
    expect(out).toContain("Sin resultados.");
  });

  it("RF-8.E1: blank text is exit 2", async () => {
    expect((await find("   ")).code).toBe(2);
  });

  it("RF-8.F1: a vault that does not exist is exit 2", async () => {
    const { code } = await run(["find", "x", "--vault", path.join(tmp, "no")]);
    expect(code).toBe(2);
  });

  it("RF-8.S1: a system error does not print the absolute path", async () => {
    let err = "";
    const fail = () =>
      Promise.reject(
        Object.assign(new Error(`EIO: ${root}/a.md`), { code: "EIO" })
      );
    const code = await executeBrain(["find", "x", "--vault", root], {
      stdout: () => {},
      stderr: text => (err += text),
      env: {},
      homeDir: path.join(tmp, "home"),
      vault: { list: fail, read: fail },
    });
    expect(code).toBe(2);
    expect(err).toContain("EIO");
    expect(err).not.toContain(tmp);
  });
});
