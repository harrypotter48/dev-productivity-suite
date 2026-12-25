// 012: RF-4.H1, RF-6.H1, RF-8.E1, RF-9.H1, RF-9.F1, RF-22.F1.
import type { Access } from "../../domain/brain/access.js";
import type { Note } from "../../domain/brain/note.js";
import { rankNotes } from "../../domain/brain/rank.js";

import {
  loadNotes,
  referenceOf,
  scopeNotices,
  type BrainDeps,
  type Loaded,
} from "./brain-notes.js";

export interface SearchRequest {
  query: string;
  access: Access;
  tags?: string[];
  type?: string;
}

export interface SearchHit {
  ref: string;
  path: string;
  type: string | null;
  status: string | null;
  lead: string | null;
  noMetadata?: true;
}

export interface SearchResult {
  hits: SearchHit[];
  notices: string[];
}

const NAMED_UNREADABLE = 3;
/** `inbox` is how captures are asked for; their notes say `captura`. */
const typeName = (type: string): string =>
  type === "inbox" ? "captura" : type;

/** The notes that answer a search, most relevant first. */
export function matchingNotes(notes: Note[], request: SearchRequest): Note[] {
  const type = request.type && typeName(request.type);
  const candidates = notes.filter(note => {
    if (type ? note.meta?.tipo !== type : note.meta?.tipo === "captura") {
      return false;
    }
    return (request.tags ?? []).every(tag => note.meta?.tags.includes(tag));
  });
  return rankNotes(request.query, candidates);
}

export function searchNotices(
  access: Access,
  unreadable: Loaded["unreadable"]
): string[] {
  const notices = scopeNotices(access);
  // 013: RF-1.F1.
  for (const item of unreadable.slice(0, NAMED_UNREADABLE)) {
    notices.push(`no se pudo leer ${item.path} (${item.reason})`);
  }
  if (unreadable.length > NAMED_UNREADABLE) {
    notices.push(`y ${unreadable.length - NAMED_UNREADABLE} más sin leer`);
  }
  return notices;
}

export async function searchNotes(
  deps: BrainDeps,
  root: string,
  request: SearchRequest
): Promise<SearchResult> {
  const { notes, unreadable } = await loadNotes(deps, root, request.access);
  const reference = referenceOf(notes);
  const hits = matchingNotes(notes, request).map(note => ({
    ref: reference(note),
    path: note.path,
    type: note.meta?.tipo ?? null,
    status: note.meta?.estado ?? null,
    lead: note.lead ?? null,
    ...(note.meta ? {} : { noMetadata: true as const }),
  }));

  return { hits, notices: searchNotices(request.access, unreadable) };
}
