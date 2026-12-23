// 012: RF-6.H1, RF-6.E1, RF-6.E4.
import { boundMarks, type Note } from "./note.js";

const STOP_WORDS = new Set(
  (
    "a al como con cual cuales de del el en es esta este la las lo los mas me mi " +
    "no o para por que se segun si sin son su sus un una uno y ya hay the of to in and or"
  ).split(" ")
);
const STEM = 6;
const WEIGHTS = { title: 3, tags: 2, lead: 2, headings: 1, body: 1 };
const K1 = 1.2;
const B = 0.75;

function words(text: string): string[] {
  return boundMarks(text)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const stem = (word: string): string => word.slice(0, STEM);

/** Query terms; a query made only of stop words is searched as written. */
function queryTerms(query: string): string[] {
  const all = words(query);
  const useful = all.filter(w => !STOP_WORDS.has(w));
  return [...new Set((useful.length ? useful : all).map(stem))];
}

interface Indexed {
  note: Note;
  frequency: Map<string, number>;
  length: number;
}

function index(note: Note, wanted: Set<string>): Indexed {
  const fields: [string, number][] = [
    [note.title, WEIGHTS.title],
    [note.meta?.tags.join(" ") ?? "", WEIGHTS.tags],
    [note.lead ?? "", WEIGHTS.lead],
    [note.sections.map(s => s.heading).join(" "), WEIGHTS.headings],
    [note.body, WEIGHTS.body],
  ];
  const frequency = new Map<string, number>();
  let length = 0;
  for (const [text, weight] of fields) {
    for (const word of words(text)) {
      length += weight;
      const term = stem(word);
      if (wanted.has(term)) {
        frequency.set(term, (frequency.get(term) ?? 0) + weight);
      }
    }
  }
  return { note, frequency, length };
}

/** Indexes point to notes and replaced notes are outdated: both go lower. */
function factor(note: Note): number {
  let value = note.meta?.tipo === "indice" ? 0.5 : 1;
  if (note.meta?.estado === "borrador") value *= 0.85;
  if (note.meta?.estado === "obsoleto") value *= 0.3;
  return value;
}

/** Notes holding at least one query word, most relevant first; ties go by path (BM25). */
export function rankNotes(query: string, notes: Note[]): Note[] {
  const terms = queryTerms(query);
  const wanted = new Set(terms);
  const indexed = notes.map(note => index(note, wanted));
  const average =
    indexed.reduce((sum, d) => sum + d.length, 0) / (indexed.length || 1);
  const idf = new Map(
    terms.map(term => {
      const count = indexed.filter(d => d.frequency.has(term)).length;
      return [
        term,
        Math.log(1 + (indexed.length - count + 0.5) / (count + 0.5)),
      ];
    })
  );
  return indexed
    .filter(d => d.frequency.size > 0)
    .map(d => {
      let score = 0;
      for (const [term, tf] of d.frequency) {
        const norm = K1 * (1 - B + (B * d.length) / average);
        score += (idf.get(term)! * tf * (K1 + 1)) / (tf + norm);
      }
      return { note: d.note, score: score * factor(d.note) };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.note.path < b.note.path ? -1 : a.note.path > b.note.path ? 1 : 0)
    )
    .map(d => d.note);
}
