// 012: RF-10.H1, RF-10.E1, RF-10.F1, RF-19.H1, RF-13.F1.
import {
  WITH_EXCLUSIONS,
  type FindResult,
  type Line,
} from "../../../../application/queries/brain-find.js";
import type {
  ReadError,
  ReadNote,
} from "../../../../application/queries/brain-read.js";
import type { SearchResult } from "../../../../application/queries/brain-search.js";

const CONTROL =
  // eslint-disable-next-line no-control-regex -- control characters are the target of this pattern
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

/** Note text may carry terminal control sequences: they are removed, line breaks and tabs stay. */
export const clean = (text: string): string => text.replace(CONTROL, "");

/** For values that must stay on one line. */
export const oneLine = (text: string): string =>
  clean(text).replace(/[\t\n]/g, " ");

export const toJson = (document: unknown): string =>
  `${JSON.stringify(document, (_key, value: unknown) =>
    typeof value === "string" ? clean(value) : value
  )}\n`;

/** Whole results are dropped until the text, footer included, fits in `maxChars`. */
export function searchText(
  result: SearchResult,
  limit: number,
  maxChars: number
): string {
  const entries = result.hits.slice(0, limit).map(hit => {
    const data = hit.noMetadata
      ? ["sin metadatos"]
      : [hit.type, hit.status].filter((v): v is string => v !== null);
    return (
      `${oneLine([hit.ref, ...data].join(" · "))}\n` +
      `  ${oneLine(hit.lead ?? "(sin conclusión)")}\n`
    );
  });
  const render = (shown: number): string => {
    const omitted = result.hits.length - shown;
    const footer = [
      ...(omitted > 0 ? [`${omitted} más sin mostrar`] : []),
      ...result.notices,
    ].map(line => `— ${oneLine(line)}\n`);
    const head = result.hits.length === 0 ? "Sin resultados.\n" : "";
    return head + entries.slice(0, shown).join("") + footer.join("");
  };
  let shown = entries.length;
  while (shown > 0 && render(shown).length > maxChars) shown--;
  return render(shown);
}

function noteText(note: ReadNote): string {
  const data = note.noMetadata
    ? ["sin metadatos"]
    : [note.type, note.status].filter((v): v is string => v !== null);
  const head = [
    oneLine(`# ${note.title}`),
    oneLine([note.path, ...data].join(" · ")),
  ];
  const successor = note.successor;
  if (successor?.next) head.push(oneLine(`Sucesora: ${successor.next}`));
  if (successor?.last) {
    head.push(oneLine(`Última de la cadena: ${successor.last}`));
  }
  if (successor?.unavailable) head.push("sucesora no disponible");
  if (successor?.cycle) head.push("aviso: ciclo de sucesoras");

  if (note.content !== undefined) {
    return `${head.join("\n")}\n\n${clean(note.content)}`;
  }
  if (note.section) {
    const sections = note.section.map(
      s => `[${s.id}, líneas ${s.from}-${s.to}]\n${clean(s.content)}\n`
    );
    return `${head.join("\n")}\n\n${sections.join("\n")}`;
  }
  const condition = (label: string, value: string | null | undefined) =>
    value ? `Cuándo ${label}:\n${clean(value)}` : `Sin «cuándo ${label}»`;
  return `${[
    ...head,
    note.lead ? `Conclusión: ${oneLine(note.lead)}` : "Sin conclusión",
    condition("aplica", note.cuandoAplica),
    condition("no aplica", note.cuandoNoAplica),
    `Secciones: ${oneLine(note.sections?.join(", ") || "ninguna")}`,
  ].join("\n")}\n`;
}

export const noticeText = (notices: string[]): string =>
  notices.map(line => `— ${oneLine(line)}\n`).join("");

export const readText = (notes: ReadNote[], notices: string[]): string =>
  `${notes.map(noteText).join("\n")}${notes.length > 0 && notices.length > 0 ? "\n" : ""}${noticeText(notices)}`;

export function errorText(error: ReadError): string {
  const list = error.candidates.join(", ");
  const detail = {
    "no-existe": "no existe",
    ambigua: `ambigua; candidatas: ${list}`,
    ilegible: `no se pudo leer (${error.reason})`,
    "sin-seccion": `no tiene esa sección; disponibles: ${list || "ninguna"}`,
  }[error.kind];
  return `${oneLine(`«${error.ref}»: ${detail}`)}\n`;
}

// 013: RF-2.H1, RF-5.H1, RF-5.E1, RF-6.E1, RF-6.E2.
const BODY_CHARS = 3000;
const EXCLUSION_CHARS = 600;
const LEAD_CHARS = 600;
const LIST_CHARS = 600;
const FIELD_CHARS = 200;
const CUT_MARK = " […]";

/** One output line: no controls nor Unicode line separators. */
const single = (text: string): string =>
  oneLine(text).replace(/[\u2028\u2029]/g, " ");

const capped = (text: string, limit: number): string =>
  text.length > limit
    ? text.slice(0, limit - CUT_MARK.length) + CUT_MARK
    : text;

const field = (text: string): string => capped(single(text), FIELD_CHARS);

/** Tabs stay: indentation is part of the quoted text. */
const numbered = ({ line, text }: Line): string =>
  `${line}|${clean(text).replace(/[\n\u2028\u2029]/g, " ")}`;

/** Whole lines up to `budget`; a line that could never fit is shortened. */
function cutLines(
  lines: Line[],
  budget: number
): { text: string; cut: boolean } {
  const kept: string[] = [];
  let used = 0;
  for (const item of lines) {
    const row = numbered(item);
    if (used + row.length + 1 > budget) {
      const room = budget - used - CUT_MARK.length - 1;
      // A shortened line keeps its whole number: without it, it would cite another one.
      const prefix = `${item.line}|`.length;
      if ((kept.length === 0 || row.length >= budget) && room > prefix) {
        kept.push(row.slice(0, room) + CUT_MARK);
      }
      return { text: kept.map(r => `${r}\n`).join(""), cut: true };
    }
    kept.push(row);
    used += row.length + 1;
  }
  return { text: kept.map(r => `${r}\n`).join(""), cut: false };
}

function findEntry(
  hit: FindResult["results"][number],
  index: number,
  budget: number
): string {
  const data = hit.noMetadata
    ? ["sin metadatos"]
    : [hit.type, hit.status].filter((v): v is string => v !== null);
  let out = `## ${[hit.ref, ...data, hit.path].map(field).join(" · ")} (${hit.totalLines} líneas)\n`;
  if (hit.successor?.next) out += `Sucesora: ${field(hit.successor.next)}\n`;
  if (hit.successor?.last) {
    out += `Última de la cadena: ${field(hit.successor.last)}\n`;
  }
  if (hit.successor?.unavailable) out += "sucesora no disponible\n";
  if (hit.successor?.cycle) out += "aviso: ciclo de sucesoras\n";
  const list = (items: string[]): string =>
    `Secciones: ${capped(single(items.join(", ") || "ninguna"), LIST_CHARS)}\n`;

  if (hit.body) {
    const body = cutLines(hit.body, budget);
    out += body.text;
    if (body.cut) {
      out += `[recortada]\n${list(hit.sections.map(s => `${s.id} ${s.from}-${s.to}`))}`;
    }
    return out;
  }
  const lead = cutLines(hit.lead, LEAD_CHARS);
  out += hit.lead.length ? lead.text : "Sin conclusión\n";
  if (lead.cut) out += "[recortado]\n";
  if (index < WITH_EXCLUSIONS) {
    if (hit.cuandoNoAplica?.length) {
      const exclusion = cutLines(hit.cuandoNoAplica, EXCLUSION_CHARS);
      out += `Cuándo no aplica:\n${exclusion.text}${exclusion.cut ? "[recortado]\n" : ""}`;
    }
    out += list(hit.sections.map(s => s.id));
  }
  return out;
}

/** Whole results are dropped from the last one; the first one is shortened instead. */
export function findText(result: FindResult, maxChars: number): string {
  const total = result.results.length + result.omitted;
  const render = (shown: number, budget: number): string => {
    const omitted = total - shown;
    const footer = [
      ...(omitted > 0 ? [`${omitted} más sin mostrar`] : []),
      ...result.notices,
    ].map(line => `— ${oneLine(line)}\n`);
    const entries = result.results
      .slice(0, shown)
      .map((hit, i) => findEntry(hit, i, budget));
    const head = total === 0 ? "Sin resultados.\n" : "";
    return head + entries.join("\n") + footer.join("");
  };

  let shown = result.results.length;
  let budget = BODY_CHARS;
  let out = render(shown, budget);
  while (shown > 1 && out.length > maxChars) out = render(--shown, budget);
  while (budget > 0 && out.length > maxChars) {
    budget = Math.max(budget - (out.length - maxChars), 0);
    out = render(shown, budget);
  }
  return out;
}
