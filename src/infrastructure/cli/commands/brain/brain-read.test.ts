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

interface NoteSpec {
  title?: string;
  front?: string[];
  lead?: string;
  body?: string;
}

function note(file: string, spec: NoteSpec = {}): void {
  const title = spec.title ?? path.basename(file, ".md");
  write(
    file,
    [
      "---",
      ...(spec.front ?? ["tipo: conocimiento", "estado: vigente"]),
      "---",
      `# ${title}`,
      "",
      spec.lead === "" ? "" : `> ${spec.lead ?? `Conclusión de ${title}.`}`,
      "",
      spec.body ?? "",
      "",
    ].join("\n")
  );
}

const obsolete = (successor: string) => [
  "tipo: decision",
  "estado: obsoleto",
  `reemplazada_por: "[[${successor}]]"`,
];

const FULL_BODY = [
  "## Cuándo aplica",
  "Con varios entornos.",
  "## Cuándo no aplica",
  "Con un solo entorno.",
  "## Ejemplo",
  "texto-del-ejemplo",
  "### Detalle",
  "texto-del-detalle",
].join("\n");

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

const read = (...args: string[]) => run(["read", ...args, "--vault", root]);

/** Output of a reference that cannot be read, with the reference itself blanked. */
async function refusal(ref: string, ...options: string[]) {
  const result = await read(ref, ...options);
  return { ...result, err: result.err.split(ref).join("REF") };
}

beforeEach(() => {
  locked = [];
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-read-")));
  root = path.join(tmp, "vault");
  fs.mkdirSync(path.join(root, ".obsidian"), { recursive: true });
});

afterEach(() => {
  for (const full of locked) fs.chmodSync(full, 0o700);
  fs.rmSync(tmp, { recursive: true, force: true });
});

function secrets(): void {
  write("personal/diario.md", "---\naliases: [apodo-privado]\n---\n# Diario privado\n\nsecreto\n");
  write("productos/trabajo/api.md", "---\naliases: [apodo-trabajo]\n---\n# Api interna\n\nsecreto\n");
  write("productos/personal/app.md", "---\naliases: [apodo-app]\n---\n# App propia\n\nsecreto\n");
}

describe("012-brain read", () => {
  it("RF-12.H1: conditions, lead and the other section ids, without their text", async () => {
    note("k/build.md", { title: "Build once", lead: "Promueve el artefacto.", body: FULL_BODY });
    const { code, out } = await read("Build once");
    expect(code).toBe(0);
    for (const expected of ["k/build.md", "vigente", "Promueve el artefacto.", "Con varios entornos.", "Con un solo entorno.", "ejemplo"]) {
      expect(out).toContain(expected);
    }
    expect(out).not.toContain("texto-del-ejemplo");
  });

  it("RF-12.E1: two references come out in the order asked", async () => {
    note("a.md", { lead: "primera" });
    note("b.md", { lead: "segunda" });
    const { code, out } = await read("b", "a.md");
    expect(code).toBe(0);
    expect(out.indexOf("segunda")).toBeGreaterThan(-1);
    expect(out.indexOf("primera")).toBeGreaterThan(out.indexOf("segunda"));
  });

  it("RF-12.F1: the valid one is printed, the other reported, exit 1", async () => {
    note("a.md", { lead: "primera" });
    const { code, out, err } = await read("a", "no-hay");
    expect(code).toBe(1);
    expect(out).toContain("primera");
    expect(err).toContain("no-hay");
  });

  it("RF-12.S1 RF-12.S2 RF-12.S3: paths that leave what is readable find nothing", async () => {
    secrets();
    note("knowledge/a.md");
    fs.writeFileSync(path.join(tmp, "fuera.md"), "# Fuera\n\nsecreto\n");
    const missing = await refusal("no-hay");
    expect(missing.code).toBe(1);
    for (const ref of [
      "../fuera.md",
      "knowledge/../personal/diario.md",
      path.join(root, "knowledge/a.md"),
      "Personal/diario.md",
      "PERSONAL/diario.md",
    ]) {
      expect(await refusal(ref)).toEqual(missing);
    }
  });

  it("RF-12.S4 RF-16.S1: title and alias only in personal/ look like nothing", async () => {
    secrets();
    const missing = await refusal("no-hay");
    expect(missing.code).toBe(1);
    for (const ref of ["Diario privado", "apodo-privado", "personal/diario.md"]) {
      expect(await refusal(ref)).toEqual(missing);
    }
  });

  it("RF-3.S1 RF-4.S1: a product note is nothing without its scope", async () => {
    secrets();
    for (const options of [[], ["--scope", "personal"]]) {
      const missing = await refusal("no-hay", ...options);
      expect(missing.code).toBe(1);
      expect(await refusal("productos/trabajo/api.md", ...options)).toEqual(missing);
    }
  });

  it("RF-3.S2: with scope trabajo a personal product note is nothing by path, title or alias", async () => {
    secrets();
    const missing = await refusal("no-hay", "--scope", "trabajo");
    expect(missing.code).toBe(1);
    for (const ref of ["productos/personal/app.md", "App propia", "apodo-app"]) {
      expect(await refusal(ref, "--scope", "trabajo")).toEqual(missing);
    }
  });

  it("RF-3.S3 RF-5.H1: personal/ is read only with --include-personal", async () => {
    secrets();
    const without = await read("Diario privado", "--scope", "personal");
    expect(without.code).toBe(1);
    expect(without.out).not.toContain("secreto");
    const withIt = await read("Diario privado", "--include-personal", "--full");
    expect(withIt.code).toBe(0);
    expect(withIt.out).toContain("secreto");
  });

  it("RF-13.E1 RF-13.E2: each missing condition is declared on its own", async () => {
    note("sin-aplica.md", { body: "## Cuándo no aplica\nNunca en local." });
    note("sin-no.md", { body: "## Cuándo aplica\nSiempre en CI." });
    const first = await read("sin-aplica");
    expect(first.out).toContain("Sin «cuándo aplica»");
    expect(first.out).toContain("Nunca en local.");
    const second = await read("sin-no");
    expect(second.out).toContain("Siempre en CI.");
    expect(second.out).toContain("Sin «cuándo no aplica»");
  });

  it("RF-13.F1: a note without opening quote says so", async () => {
    note("a.md", { lead: "" });
    expect((await read("a")).out).toContain("Sin conclusión");
  });

  it("RF-14.H1: one section with its source lines", async () => {
    write("a.md", "# A\n\n## Síntoma\nfalla\n## Cómo detectarlo la próxima vez\nmirar el log\n## Otra\nno\n");
    const { code, out } = await read("a.md", "--section", "deteccion");
    expect(code).toBe(0);
    expect(out).toContain("líneas 5-6");
    expect(out).toContain("mirar el log");
    expect(out).not.toContain("falla");
    expect(out).not.toContain("## Otra");
  });

  it("RF-14.E1: a heading inside a code block is not a section", async () => {
    note("a.md", { body: "## Real\n```md\n## Falso\n```\nfin" });
    const inside = await read("a", "--section", "falso");
    expect(inside.code).toBe(1);
    expect(inside.err).toContain("real");
    expect((await read("a", "--section", "real")).out).toContain("fin");
  });

  it("RF-14.E2: two headings with the same id are printed whole", async () => {
    note("a.md", { body: "## Cuándo no aplica\nuno\n### Sub\ndos\n## Ejemplo\nx\n## Límite\ntres" });
    const { out } = await read("a", "--section", "cuando_no_aplica");
    for (const expected of ["uno", "### Sub", "dos", "tres"]) expect(out).toContain(expected);
    expect(out).not.toContain("## Ejemplo");
  });

  it("RF-14.F1: an empty section id is exit 2", async () => {
    note("a.md");
    const { code, out, err } = await read("a", "--section", "");
    expect(code).toBe(2);
    expect(out).toBe("");
    expect(err).toContain("--section");
  });

  it("RF-15.H1 RF-15.E1: the whole note, however long", async () => {
    note("a.md", { body: `## Largo\n${"linea larga\n".repeat(500)}final-real` });
    const { code, out } = await read("a", "--full");
    expect(code).toBe(0);
    expect(out).toContain(fs.readFileSync(path.join(root, "a.md"), "utf8"));
  });

  it("RF-15.F1 RF-16.H1: a reference that does not exist is exit 1", async () => {
    note("a.md");
    for (const options of [["--full"], []]) {
      const { code, out, err } = await read("No existe", ...options);
      expect(code).toBe(1);
      expect(out).toBe("");
      expect(err).toContain("no existe");
    }
  });

  it("RF-16.E1: a repeated title lists both paths", async () => {
    note("uno/a.md", { title: "Cache" });
    note("dos/b.md", { title: "Cache" });
    const { code, err } = await read("Cache");
    expect(code).toBe(1);
    expect(err).toContain("ambigua");
    expect(err).toContain("uno/a.md");
    expect(err).toContain("dos/b.md");
  });

  it("RF-16.F1: a missing section lists the available ones", async () => {
    note("a.md", { body: FULL_BODY });
    const { code, err } = await read("a", "--section", "nada");
    expect(code).toBe(1);
    expect(err).toContain("cuando_aplica");
    expect(err).toContain("ejemplo");
  });

  it("RF-16.S1 RF-16.S2: a duplicate out of reach does not make it ambiguous", async () => {
    note("a.md", { title: "Cache", lead: "la común" });
    note("personal/p.md", { title: "Cache" });
    note("productos/trabajo/t.md", { title: "Cache" });
    const { code, out, err } = await read("Cache", "--scope", "personal");
    expect(code).toBe(0);
    expect(out).toContain("la común");
    expect(out + err).not.toMatch(/p\.md|t\.md/);
  });

  it("RF-17.H1: an obsolete note names its successor", async () => {
    note("vieja.md", { front: obsolete("nueva") });
    note("nueva.md");
    const { code, out } = await read("vieja");
    expect(code).toBe(0);
    expect(out).toContain("Sucesora: nueva");
  });

  it("RF-17.E2: a chain of three names the direct and the last one", async () => {
    note("uno.md", { front: obsolete("dos") });
    note("dos.md", { front: obsolete("tres") });
    note("tres.md");
    const { out } = await read("uno");
    expect(out).toContain("Sucesora: dos");
    expect(out).toContain("Última de la cadena: tres");
  });

  it("RF-17.E1: a cycle ends with a warning", async () => {
    note("uno.md", { front: obsolete("dos") });
    note("dos.md", { front: obsolete("uno") });
    const { code, out } = await read("uno");
    expect(code).toBe(0);
    expect(out).toContain("ciclo");
  });

  it("RF-17.F1 RF-17.S1: a successor in personal/ reads like a missing one", async () => {
    note("vieja.md", { front: obsolete("Diario privado") });
    const absent = await read("vieja");
    expect(absent.out).toContain("sucesora no disponible");
    secrets();
    const hidden = await read("vieja");
    expect(hidden.out).toBe(absent.out);
    expect(hidden.out).not.toContain("Diario");
  });

  it("RF-17.S2: nothing past a successor out of reach is shown", async () => {
    note("uno.md", { front: obsolete("dos") });
    note("dos.md", { front: obsolete("Api interna") });
    note("productos/trabajo/api.md", { title: "Api interna", front: obsolete("final-visible") });
    note("final-visible.md");
    const { out } = await read("uno");
    expect(out).toContain("Sucesora: dos");
    expect(out).toContain("sucesora no disponible");
    expect(out).not.toMatch(/Api interna|final-visible/);
  });

  it("RF-19.E2: JSON holds the note and the error, exit 1", async () => {
    note("a.md", { body: FULL_BODY });
    const { code, out } = await read("a", "no-hay", "--format", "json");
    expect(code).toBe(1);
    const document = JSON.parse(out);
    expect(document).toMatchObject({
      schema: 1,
      notes: [{ ref: "a", path: "a.md", status: "vigente", cuandoAplica: "Con varios entornos.", sections: ["ejemplo"] }],
      errors: [{ ref: "no-hay", kind: "no-existe", candidates: [] }],
    });
  });

  it("RF-21.F1: --section with --full is exit 2", async () => {
    note("a.md");
    const { code, out, err } = await read("a", "--full", "--section", "x");
    expect(code).toBe(2);
    expect(out).toBe("");
    expect(err).toContain("--full");
  });

  it("RF-22.E1: a note over 2 MiB is exit 1 with the cause", async () => {
    write("grande.md", "x".repeat(2 * 1024 * 1024 + 1));
    const { code, out, err } = await read("grande.md");
    expect(code).toBe(1);
    expect(out).toBe("");
    expect(err).toContain("tamaño");
    expect(err).not.toContain(root);
  });

  it("RF-23.S1: a link to an excluded folder is nothing", async () => {
    write("templates/Decision.md", "# Plantilla\n");
    fs.symlinkSync(path.join(root, "templates"), path.join(root, "atajo"));
    const { code, err } = await read("atajo/Decision.md");
    expect(code).toBe(1);
    expect(err).toContain("no existe");
  });

  it("RF-6.E3 (read): a read-only vault can be read", async () => {
    note("a.md", { lead: "solo lectura" });
    fs.chmodSync(root, 0o500);
    locked.push(root);
    const { code, out } = await read("a");
    expect(code).toBe(0);
    expect(out).toContain("solo lectura");
  });

  it("RF-12.H1 (terminal): --full removes control sequences", async () => {
    write("a.md", "# A\n\nrojo\u001b[31m fin\n");
    const { out } = await read("a.md", "--full");
    expect(out).toContain("fin");
    expect(out).not.toContain("\u001b");
  });
});
