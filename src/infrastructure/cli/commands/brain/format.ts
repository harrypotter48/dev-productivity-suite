// 012: RF-10.H1, RF-10.E1, RF-10.F1, RF-19.H1, RF-13.F1.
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
