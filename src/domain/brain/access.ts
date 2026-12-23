// 012: RF-3.H1, RF-3.S1, RF-4.H1, RF-5.E1, INV-2, INV-3.
export type Scope = "trabajo" | "personal";

export interface Access {
  scope?: Scope;
  includePersonal: boolean;
}

export type Area = "comun" | "trabajo" | "personal" | "privada" | "excluida";

const EXCLUDED_FILES = new Set(["agents.md", "claude.md"]);

/**
 * Area of a vault-relative path ("/" separated).
 * Case and Unicode form are folded so that `Personal/` cannot get past the rules.
 */
export function classify(path: string): Area {
  const segments = path.normalize("NFC").toLowerCase().split("/");
  const name = segments[segments.length - 1];
  const hidden = segments.some(
    s => s === "" || s.startsWith(".") || s === "templates"
  );
  if (hidden || EXCLUDED_FILES.has(name) || name.endsWith(".excalidraw.md")) {
    return "excluida";
  }
  const [top, sub] = segments;
  if (segments.length > 1 && top === "personal") return "privada";
  if (segments.length > 2 && (top === "productos" || top === "projects")) {
    if (sub === "personal") return "personal";
    if (top === "productos" && sub === "trabajo") return "trabajo";
    return "excluida";
  }
  return "comun";
}

/** Whether a note may be listed, read or named. */
export function isReadable(path: string, access: Access): boolean {
  const area = classify(path);
  if (area === "comun") return true;
  if (area === "privada") return access.includePersonal;
  return area !== "excluida" && area === access.scope;
}
