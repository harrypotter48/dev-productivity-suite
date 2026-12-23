import { classify, isReadable, type Access, type Area } from "./access.js";

const COMUN: Access = { includePersonal: false };
const TRABAJO: Access = { scope: "trabajo", includePersonal: false };
const PERSONAL: Access = { scope: "personal", includePersonal: false };

const AREAS: [string, Area][] = [
  ["Home.md", "comun"],
  ["knowledge/ci/build-once.md", "comun"],
  ["knowledge/personal/nota.md", "comun"],
  ["productos/Productos.md", "comun"],
  ["projects/Proyectos.md", "comun"],
  ["productos/trabajo/pagos/api.md", "trabajo"],
  ["productos/personal/app/api.md", "personal"],
  ["projects/personal/cli/idea.md", "personal"],
  ["personal/diario.md", "privada"],
  ["Personal/diario.md", "privada"],
  ["Productos/Trabajo/api.md", "trabajo"],
  ["productos/otro/nota.md", "excluida"],
  ["projects/trabajo/nota.md", "excluida"],
  ["templates/Decision.md", "excluida"],
  ["knowledge/templates/x.md", "excluida"],
  [".obsidian/x.md", "excluida"],
  ["knowledge/.oculta.md", "excluida"],
  ["AGENTS.md", "excluida"],
  ["knowledge/CLAUDE.md", "excluida"],
  ["knowledge/plano.excalidraw.md", "excluida"],
];

const SAMPLE = [
  "knowledge/comun.md",
  "productos/trabajo/a.md",
  "productos/personal/b.md",
  "projects/personal/c.md",
  "personal/d.md",
  "templates/e.md",
  "productos/otro/f.md",
];

const readable = (access: Access) => SAMPLE.filter((p) => isReadable(p, access));

describe("012-brain access", () => {
  it.each(AREAS)("RF-3.H1 (area): %s is %s", (path, area) => {
    expect(classify(path)).toBe(area);
  });

  it("RF-4.H1 (acceso): without scope only the common notes are readable", () => {
    expect(readable(COMUN)).toEqual(["knowledge/comun.md"]);
  });

  it("RF-3.H1 (acceso): scope trabajo adds only the work product", () => {
    expect(readable(TRABAJO)).toEqual([
      "knowledge/comun.md",
      "productos/trabajo/a.md",
    ]);
  });

  it("RF-3.E1 RF-3.S1 (acceso): scope personal adds both personal folders and no work note", () => {
    expect(readable(PERSONAL)).toEqual([
      "knowledge/comun.md",
      "productos/personal/b.md",
      "projects/personal/c.md",
    ]);
  });

  it("RF-5.E1 (acceso): include-personal without scope adds personal/ and no product", () => {
    expect(readable({ includePersonal: true })).toEqual([
      "knowledge/comun.md",
      "personal/d.md",
    ]);
  });
});
