import { parseNote } from "./note.js";

const yaml = (text: string): unknown =>
  text.includes("roto")
    ? undefined
    : Object.fromEntries(
        text
          .split("\n")
          .filter(l => l.includes(": "))
          .map(l => l.split(": "))
      );

describe("012-brain parseNote", () => {
  it("RF-7.H1 (nota): reads title, lead and metadata", () => {
    const note = parseNote(
      "knowledge/build.md",
      "---\ntipo: conocimiento\nestado: borrador\n---\n# Build once\n\n> Construye una vez\n> y promueve.\n\n## Cuándo aplica\nSiempre.\n",
      yaml
    );
    expect(note.title).toBe("Build once");
    expect(note.lead).toBe("Construye una vez y promueve.");
    expect(note.meta).toMatchObject({ tipo: "conocimiento", estado: "borrador" });
    expect(note.sections.map(s => s.heading)).toEqual(["Cuándo aplica"]);
  });

  it("RF-7.E1 (nota): a quote further down is not the lead", () => {
    const note = parseNote("a.md", "# A\n\nTexto.\n\n> Cita suelta.\n", yaml);
    expect(note.title).toBe("A");
    expect(note.lead).toBeUndefined();
  });

  it("RF-18.H1 (nota): without heading or frontmatter the file name is the title", () => {
    const note = parseNote("knowledge/sin-titulo.md", "solo texto\n", yaml);
    expect(note.title).toBe("sin-titulo");
    expect(note.meta).toBeUndefined();
    expect(note.body).toContain("solo texto");
  });

  it("RF-18.S1 (nota): a broken frontmatter is not part of the body", () => {
    const note = parseNote("a.md", "---\nroto: SECRETO\n---\n# A\nvisible\n", yaml);
    expect(note.meta).toBeUndefined();
    expect(note.body).toContain("visible");
    expect(note.body).not.toContain("SECRETO");
  });

  it("RF-6.S2 (nota): a hostile 1 MiB note is parsed in linear time", () => {
    const hostile = `# T\n${"> ".repeat(1000)}\n${"#".repeat(300_000)}\n${"[[ ".repeat(200_000)}\n`;
    const started = Date.now();
    const note = parseNote("a.md", hostile, yaml);
    expect(note.title).toBe("T");
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
