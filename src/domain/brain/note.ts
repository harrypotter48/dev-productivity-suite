// 012: RF-7.H1, RF-12.H1, RF-13.E1, RF-14.E1, RF-14.E2, RF-18.H1, RF-18.S1.
export interface NoteMeta {
  tipo?: string;
  estado?: string;
  tags: string[];
  aliases: string[];
  reemplazadaPor?: string;
}

export interface Section {
  id: string;
  heading: string;
  /** First and last line in the file, 1-based. */
  from: number;
  to: number;
}

export interface Note {
  path: string;
  title: string;
  meta?: NoteMeta;
  lead?: string;
  /** 1-based file lines of the lead quote. */
  leadLines?: number[];
  /** First line after the frontmatter, 1-based. */
  bodyFrom?: number;
  sections: Section[];
  body: string;
}

/** Headings of the template contract v0; any other one gets an id from its own text. */
const KNOWN_HEADINGS: Record<string, string> = {
  "cuando-aplica": "cuando_aplica",
  "cuando-no-aplica": "cuando_no_aplica",
  limite: "cuando_no_aplica",
  decision: "decision",
  contexto: "contexto",
  consecuencias: "consecuencias",
  "alternativas-descartadas": "alternativas",
  sintoma: "sintoma",
  causa: "causa",
  solucion: "solucion",
  "como-detectarlo": "deteccion",
  "como-detectarlo-la-proxima-vez": "deteccion",
};

/**
 * Very long runs of combining marks make Unicode normalization quadratic; no real text needs more than a few.
 */
export const boundMarks = (value: string): string =>
  value.replace(/(\p{M}{8})\p{M}+/gu, "$1");

/** A larger frontmatter is not parsed: the parser compares every key with the previous ones. */
const MAX_FRONTMATTER = 64 * 1024;

export function sectionId(heading: string): string {
  const slug = boundMarks(heading)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join("-");
  return KNOWN_HEADINGS[slug] ?? slug;
}

const text = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  return value.trim() || undefined;
};

const list = (value: unknown): string[] => {
  const items = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [];
  return items
    .filter((i): i is string | number =>
      ["string", "number"].includes(typeof i)
    )
    .map(i => String(i).trim().normalize("NFC"))
    .filter(Boolean);
};

function toMeta(value: unknown): NoteMeta | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  return {
    tipo: text(raw.tipo),
    estado: text(raw.estado),
    tags: list(raw.tags).map(t => t.replace(/^#/, "")),
    aliases: list(raw.aliases),
    reemplazadaPor: successor(raw.reemplazada_por),
  };
}

/** The declared successor as text; a value that cannot name one note still counts as declared. */
function successor(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  // An unquoted [[Note]] is read by YAML as a list inside a list.
  const leaves = Array.isArray(value) ? value.flat(2) : [value];
  const [only] = leaves;
  return leaves.length === 1 ? (text(only) ?? "[[]]") : "[[]]";
}

/** Level (1 to 6) and text of an ATX heading line, without backtracking patterns. */
function heading(line: string): { level: number; text: string } | undefined {
  let level = 0;
  while (level < 7 && line[level] === "#") level++;
  if (level === 0 || level > 6 || line[level] !== " ") return undefined;
  const rest = line.slice(level + 1).trim();
  return rest ? { level, text: rest } : undefined;
}

interface Fence {
  mark: string;
  length: number;
  /** Text after the marks: an info string when opening, nothing when closing. */
  rest: string;
}

function fenceMark(line: string): Fence | undefined {
  const start = line.trimStart();
  const mark = start[0];
  if (mark !== "`" && mark !== "~") return undefined;
  let length = 1;
  while (start[length] === mark) length++;
  if (length < 3) return undefined;
  const rest = start.slice(length).trim();
  // ```code``` inside a paragraph line is not a block.
  if (mark === "`" && rest.includes("`")) return undefined;
  return { mark, length, rest };
}

const closes = (line: Fence, open: Fence): boolean =>
  line.mark === open.mark && line.length >= open.length && line.rest === "";

export function parseNote(
  path: string,
  content: string,
  parseYaml: (yaml: string) => unknown
): Note {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  let start = 0;
  let meta: NoteMeta | undefined;
  if (lines[0]?.trimEnd() === "---") {
    const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === "---");
    if (end > 0) {
      const front = lines.slice(1, end).join("\n");
      if (front.length <= MAX_FRONTMATTER) meta = toMeta(parseYaml(front));
      start = end + 1;
    }
  }

  let title: string | undefined;
  const sections: Section[] = [];
  let open: Section | undefined;
  let fence: Fence | undefined;
  const lead: string[] = [];
  const leadLines: number[] = [];
  // The lead is the quote that opens the note: right after the title, or first if there is none.
  let leadState: "waiting" | "reading" | "done" = "waiting";

  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    const mark = fenceMark(line);
    if (fence) {
      if (mark && closes(mark, fence)) fence = undefined;
      continue;
    }
    if (mark) {
      fence = mark;
      leadState = "done";
      continue;
    }
    const found = heading(line);
    if (found) {
      if (found.level === 1 && title === undefined) {
        title = found.text;
        // The lead follows the title: a quote found before it does not count.
        lead.length = 0;
        leadLines.length = 0;
        leadState = "waiting";
        continue;
      }
      leadState = "done";
      if (found.level <= 2 && open) {
        open.to = i;
        open = undefined;
      }
      if (found.level === 2) {
        open = {
          id: sectionId(found.text),
          heading: found.text,
          from: i + 1,
          to: lines.length,
        };
        sections.push(open);
      }
      continue;
    }
    if (leadState === "done") continue;
    if (line.startsWith(">")) {
      leadState = "reading";
      lead.push(line.slice(1).trim());
      leadLines.push(i + 1);
    } else if (leadState === "reading" || line.trim() !== "") {
      leadState = "done";
    }
  }

  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, "");
  return {
    path,
    title: boundMarks(title ?? name).normalize("NFC"),
    meta,
    lead: lead.filter(Boolean).join(" ") || undefined,
    leadLines,
    bodyFrom: start + 1,
    sections,
    body: lines.slice(start).join("\n"),
  };
}
