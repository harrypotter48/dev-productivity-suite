// 012: RF-7.H1, RF-22.F1, RF-22.S1.
import type { Access } from "../../domain/brain/access.js";
import { parseNote, type Note } from "../../domain/brain/note.js";
import type { VaultSource } from "../../domain/ports/VaultSource.js";

export interface BrainDeps {
  vault: VaultSource;
  parseYaml(text: string): unknown;
}

export interface Loaded {
  /** Every readable path, in order. */
  paths: string[];
  notes: Note[];
  /** Text of each loaded note, by path. */
  contents: Map<string, string>;
  /** Readable paths or folders that could not be read, with a reason that holds no absolute path. */
  unreadable: { path: string; reason: string }[];
}

export const scopeNotices = (access: Access): string[] =>
  access.scope ? [] : ["sin --scope: productos no consultados"];

const reason = (error: unknown): string =>
  // System errors quote the absolute path, so only their code is kept.
  (error as NodeJS.ErrnoException)?.code ??
  (error instanceof Error ? error.message : "no se pudo leer");

export async function loadNotes(
  deps: BrainDeps,
  root: string,
  access: Access
): Promise<Loaded> {
  const unreadable: Loaded["unreadable"] = [];
  const paths = await deps.vault.list(root, access, folder =>
    unreadable.push({ path: `${folder}/`, reason: "carpeta ilegible" })
  );
  const notes: Note[] = [];
  const contents = new Map<string, string>();
  for (const path of paths) {
    try {
      const content = await deps.vault.read(root, path);
      notes.push(parseNote(path, content, deps.parseYaml));
      contents.set(path, content);
    } catch (error) {
      unreadable.push({ path, reason: reason(error) });
    }
  }
  return { paths, notes, contents, unreadable };
}

/** A note is named by its title when no other readable note shares it, otherwise by its path. */
export function referenceOf(notes: Note[]): (note: Note) => string {
  const count = new Map<string, number>();
  for (const note of notes) {
    count.set(note.title, (count.get(note.title) ?? 0) + 1);
  }
  // A title starting with "-" would be read back as an option.
  return note =>
    count.get(note.title) === 1 && !note.title.startsWith("-")
      ? note.title
      : note.path;
}
