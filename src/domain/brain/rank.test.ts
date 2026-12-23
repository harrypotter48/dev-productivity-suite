import type { Note } from "./note.js";
import { rankNotes } from "./rank.js";

const note = (path: string, part: Partial<Note> = {}): Note => ({
  path,
  title: path,
  sections: [],
  body: "",
  ...part,
});
const paths = (query: string, notes: Note[]) =>
  rankNotes(query, notes).map(n => n.path);

describe("012-brain rankNotes", () => {
  it("RF-6.H1 (orden): a note about the topic goes before one that mentions it", () => {
    const about = note("z.md", {
      title: "Despliegue continuo",
      lead: "Cómo hacer el despliegue.",
      body: "despliegue por etapas, despliegue repetible",
    });
    const mention = note("a.md", {
      title: "Reuniones",
      body: "en la reunión se habló una vez del despliegue y de muchas otras cosas distintas",
    });
    expect(paths("despliegue", [mention, about, note("m.md")])).toEqual([
      "z.md",
      "a.md",
    ]);
  });

  it("RF-6.E1 (tildes): accents and case do not matter", () => {
    const found = note("a.md", { title: "Migración de ÍNDICES" });
    expect(paths("migracion indices", [found])).toEqual(["a.md"]);
  });

  it("RF-6.E4 (empate): equal notes are ordered by path, one matching word is enough", () => {
    const same = { title: "Tema", body: "cache" };
    expect(paths("cache inexistente", [note("b.md", same), note("a.md", same)])).toEqual([
      "a.md",
      "b.md",
    ]);
  });

  it("RF-9.H1 (orden): index and obsolete notes weigh less", () => {
    const base = { title: "Caché", body: "cache" };
    const meta = { tags: [], aliases: [] };
    expect(
      paths("cache", [
        note("a.md", { ...base, meta: { ...meta, estado: "obsoleto" } }),
        note("b.md", { ...base, meta: { ...meta, tipo: "indice" } }),
        note("c.md", base),
      ])
    ).toEqual(["c.md", "b.md", "a.md"]);
  });
});
