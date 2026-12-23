// 012: RF-16.E1, RF-16.H1, RF-17.H1, RF-17.E1, RF-17.E2, RF-17.S1, RF-17.S2, INV-2, INV-3.
import type { Note } from "./note.js";

export type Resolution =
  | { kind: "found"; note: Note }
  | { kind: "ambiguous"; candidates: string[] }
  | { kind: "missing" };

/**
 * A reference is a path, a title or an alias, tried in that order.
 * It is only compared with `notes`, never turned into a file path, so what is not readable does not exist.
 */
export function resolveReference(reference: string, notes: Note[]): Resolution {
  const wanted = reference.normalize("NFC");
  const matchers: ((note: Note) => boolean)[] = [
    note => note.path === wanted,
    note => note.title === wanted,
    note => note.meta?.aliases.includes(wanted) === true,
  ];
  for (const matches of matchers) {
    const found = notes.filter(matches);
    if (found.length === 1) return { kind: "found", note: found[0] };
    if (found.length > 1) {
      return { kind: "ambiguous", candidates: found.map(n => n.path) };
    }
  }
  return { kind: "missing" };
}

export interface Chain {
  successors: Note[];
  /** The next successor does not exist or is not readable: it is not named nor followed. */
  unavailable: boolean;
  cycle: boolean;
}

/** `[[Note|label]]` and `[[Note#part]]` point to `Note`; a plain title is taken as written. */
function target(value: string): string {
  const link = value.startsWith("[[") && value.endsWith("]]");
  return link ? value.slice(2, -2).split("|")[0].split("#")[0].trim() : value;
}

export function successorsOf(note: Note, notes: Note[]): Chain {
  const successors: Note[] = [];
  const seen = new Set([note.path]);
  let current = note;
  while (current.meta?.estado === "obsoleto" && current.meta.reemplazadaPor) {
    const next = resolveReference(target(current.meta.reemplazadaPor), notes);
    if (next.kind !== "found") {
      return { successors, unavailable: true, cycle: false };
    }
    if (seen.has(next.note.path)) {
      return { successors, unavailable: false, cycle: true };
    }
    seen.add(next.note.path);
    successors.push(next.note);
    current = next.note;
  }
  return { successors, unavailable: false, cycle: false };
}
