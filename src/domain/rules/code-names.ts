// 003: RF-4.H1, RF-4.E1 (names compare by segment, * is one segment), RF-10.H1, RF-10.E1 (export conventions and globs).

/** `*` covers exactly one dot-separated segment; everything else must be equal. */
export function nameMatches(pattern: string, text: string): boolean {
  const wanted = pattern.split(".");
  const actual = text.split(".");
  return (
    wanted.length === actual.length &&
    wanted.every((segment, i) => segment === "*" || segment === actual[i])
  );
}

const CONVENTIONS: Record<string, RegExp> = {
  UPPER_SNAKE: /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/,
  camelCase: /^[a-z][A-Za-z0-9]*$/,
  PascalCase: /^[A-Z][A-Za-z0-9]*$/,
};

export const CONVENTION_NAMES = Object.keys(CONVENTIONS);

/** Wildcard match without regular expressions: `*` any run, `?` one character. */
export function wildcard(pattern: string, text: string): boolean {
  let p = 0;
  let t = 0;
  let star = -1;
  let mark = 0;
  while (t < text.length) {
    if (p < pattern.length && (pattern[p] === "?" || pattern[p] === text[t])) {
      p++;
      t++;
    } else if (p < pattern.length && pattern[p] === "*") {
      star = p++;
      mark = t;
    } else if (star >= 0) {
      p = star + 1;
      t = ++mark;
    } else {
      return false;
    }
  }
  while (p < pattern.length && pattern[p] === "*") p++;
  return p === pattern.length;
}

/** `spec` is a convention name or a glob with `*` or `?`. */
export function exportMatches(spec: string, name: string): boolean {
  const convention = CONVENTIONS[spec];
  return convention ? convention.test(name) : wildcard(spec, name);
}
