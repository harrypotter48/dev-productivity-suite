// 013: RF-1.H1, RF-2.H1, RF-3.H1, RF-4.H1, RF-7.H1.
import type { Note, Section } from "../../domain/brain/note.js";

import { loadNotes, referenceOf, type BrainDeps } from "./brain-notes.js";
import { successorInfo, type ReadNote } from "./brain-read.js";
import {
  matchingNotes,
  searchNotices,
  type SearchRequest,
} from "./brain-search.js";

export interface Line {
  /** 1-based line in the file. */
  line: number;
  text: string;
}

export interface FindHit {
  ref: string;
  path: string;
  type: string | null;
  status: string | null;
  noMetadata?: true;
  totalLines: number;
  successor?: ReadNote["successor"];
  lead: Line[];
  /** The whole note, only for the most relevant result. */
  body?: Line[];
  cuandoNoAplica?: Line[];
  sections: Pick<Section, "id" | "from" | "to">[];
}

export interface FindResult {
  results: FindHit[];
  omitted: number;
  notices: string[];
}

/** Results up to this position carry exclusions and section ids; the first one, its whole text. */
export const WITH_EXCLUSIONS = 3;

/** Lines of the file from `from` to `to`, blank ones left out. */
const span = (lines: string[], from: number, to: number): Line[] =>
  lines
    .slice(from - 1, to)
    .map((text, i) => ({ line: from + i, text }))
    .filter(({ text }) => text.trim() !== "");

function toHit(
  note: Note,
  content: string,
  index: number
): Omit<FindHit, "ref" | "successor"> {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  // A final line break is not one more line.
  if (lines[lines.length - 1] === "") lines.pop();
  const exclusions = note.sections
    .filter(s => s.id === "cuando_no_aplica")
    .flatMap(s => span(lines, s.from + 1, s.to));
  return {
    path: note.path,
    type: note.meta?.tipo ?? null,
    status: note.meta?.estado ?? null,
    ...(note.meta ? {} : { noMetadata: true as const }),
    totalLines: lines.length,
    lead: (note.leadLines ?? [])
      .map(line => ({
        line,
        text: lines[line - 1],
      }))
      .filter(({ text }) => text.replace(/^>/, "").trim() !== ""),
    ...(index === 0
      ? { body: span(lines, note.bodyFrom ?? 1, lines.length) }
      : {}),
    ...(index > 0 && index < WITH_EXCLUSIONS && exclusions.length > 0
      ? { cuandoNoAplica: exclusions }
      : {}),
    sections: note.sections.map(({ id, from, to }) => ({
      id,
      from,
      to: Math.min(to, lines.length),
    })),
  };
}

export async function findNotes(
  deps: BrainDeps,
  root: string,
  request: SearchRequest & { limit: number }
): Promise<FindResult> {
  const { notes, contents, unreadable } = await loadNotes(
    deps,
    root,
    request.access
  );
  const reference = referenceOf(notes);
  const matches = matchingNotes(notes, request);
  return {
    results: matches.slice(0, request.limit).map((note, index) => {
      const successor = successorInfo(note, notes, reference);
      return {
        ref: reference(note),
        ...toHit(note, contents.get(note.path)!, index),
        ...(successor ? { successor } : {}),
      };
    }),
    omitted: Math.max(matches.length - request.limit, 0),
    notices: searchNotices(request.access, unreadable),
  };
}
