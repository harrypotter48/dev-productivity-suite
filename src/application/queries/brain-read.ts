// 012: RF-12.H1, RF-14.H1, RF-15.H1, RF-16.F1, RF-17.F1, RF-22.E1.
import type { Access } from "../../domain/brain/access.js";
import type { Note, Section } from "../../domain/brain/note.js";
import { resolveReference, successorsOf } from "../../domain/brain/resolve.js";

import {
  loadNotes,
  referenceOf,
  scopeNotices,
  type BrainDeps,
  type Loaded,
} from "./brain-notes.js";

export interface ReadRequest {
  references: string[];
  access: Access;
  section?: string;
  full?: boolean;
}

export interface SectionText {
  id: string;
  from: number;
  to: number;
  content: string;
}

export interface ReadNote {
  ref: string;
  path: string;
  title: string;
  type: string | null;
  status: string | null;
  noMetadata?: true;
  successor?: {
    next?: string;
    last?: string;
    unavailable?: true;
    cycle?: true;
  };
  lead: string | null;
  cuandoAplica?: string | null;
  cuandoNoAplica?: string | null;
  sections?: string[];
  section?: SectionText[];
  content?: string;
}

export interface ReadError {
  ref: string;
  kind: "no-existe" | "ambigua" | "ilegible" | "sin-seccion";
  /** Paths for an ambiguous reference, section ids for a missing section. */
  candidates: string[];
  reason?: string;
}

export interface ReadResult {
  notes: ReadNote[];
  errors: ReadError[];
  notices: string[];
}

/** The unreadable note or folder a reference points to: by path, file name or containing folder. */
function unreadableFor(
  reference: string,
  unreadable: Loaded["unreadable"]
): Loaded["unreadable"][number] | undefined {
  const wanted = reference.normalize("NFC");
  return unreadable.find(({ path }) =>
    path.endsWith("/")
      ? wanted.startsWith(path)
      : wanted === path ||
        wanted === path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, "")
  );
}

const CONDITIONS = ["cuando_aplica", "cuando_no_aplica"];

/** What to say about the notes that replace this one; nothing when none does. */
export function successorInfo(
  note: Note,
  notes: Note[],
  reference: (note: Note) => string
): ReadNote["successor"] {
  // 013: RF-3.E1, RF-3.S1.
  const chain = successorsOf(note, notes);
  const [next] = chain.successors;
  if (!next && !chain.unavailable && !chain.cycle) return undefined;
  return {
    ...(next ? { next: reference(next) } : {}),
    ...(chain.successors.length > 1
      ? { last: reference(chain.successors[chain.successors.length - 1]) }
      : {}),
    ...(chain.unavailable ? { unavailable: true as const } : {}),
    ...(chain.cycle ? { cycle: true as const } : {}),
  };
}

/** Lines of a section, heading included, without trailing blank lines. */
function sectionText(lines: string[], section: Section): SectionText {
  let to = section.to;
  while (to > section.from && lines[to - 1].trim() === "") to--;
  return {
    id: section.id,
    from: section.from,
    to,
    content: lines.slice(section.from - 1, to).join("\n"),
  };
}

function condition(note: Note, lines: string[], id: string): string | null {
  const texts = note.sections
    .filter(s => s.id === id)
    .map(s => lines.slice(s.from, s.to).join("\n").trim())
    .filter(Boolean);
  return texts.length > 0 ? texts.join("\n\n") : null;
}

export async function readNotes(
  deps: BrainDeps,
  root: string,
  request: ReadRequest
): Promise<ReadResult> {
  const loaded = await loadNotes(deps, root, request.access);
  const reference = referenceOf(loaded.notes);
  const result: ReadResult = {
    notes: [],
    errors: [],
    notices: scopeNotices(request.access),
  };

  for (const ref of request.references) {
    const resolution = resolveReference(ref, loaded.notes);
    if (resolution.kind !== "found") {
      const broken =
        resolution.kind === "missing"
          ? unreadableFor(ref, loaded.unreadable)
          : undefined;
      result.errors.push(
        broken
          ? { ref, kind: "ilegible", candidates: [], reason: broken.reason }
          : {
              ref,
              kind: resolution.kind === "missing" ? "no-existe" : "ambigua",
              candidates:
                resolution.kind === "ambiguous" ? resolution.candidates : [],
            }
      );
      continue;
    }

    const note = resolution.note;
    const content = loaded.contents.get(note.path)!;
    const lines = content.split(/\r?\n/);
    const successor = successorInfo(note, loaded.notes, reference);
    const read: ReadNote = {
      ref,
      path: note.path,
      title: note.title,
      type: note.meta?.tipo ?? null,
      status: note.meta?.estado ?? null,
      ...(note.meta ? {} : { noMetadata: true as const }),
      lead: note.lead ?? null,
    };
    // 013: RF-3.E1.
    if (successor) read.successor = successor;

    if (request.full) {
      read.content = content;
    } else if (request.section !== undefined) {
      const wanted = note.sections.filter(s => s.id === request.section);
      if (wanted.length === 0) {
        result.errors.push({
          ref,
          kind: "sin-seccion",
          candidates: [...new Set(note.sections.map(s => s.id))],
        });
        continue;
      }
      read.section = wanted.map(s => sectionText(lines, s));
    } else {
      read.cuandoAplica = condition(note, lines, "cuando_aplica");
      read.cuandoNoAplica = condition(note, lines, "cuando_no_aplica");
      read.sections = [
        ...new Set(
          note.sections.map(s => s.id).filter(id => !CONDITIONS.includes(id))
        ),
      ];
    }
    result.notes.push(read);
  }
  return result;
}
