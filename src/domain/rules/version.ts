// 006: RF-13.H1, RF-13.E1, RF-13.F1, RF-13.S1 — the four forms of version range (exact, ^, ~, >=); no pre-release tags, no dependencies.
type Version = [number, number, number];

const parse = (text: string): Version | undefined => {
  const match = text.match(/^(\d+)\.(\d+)\.(\d+)$/);
  return match
    ? [Number(match[1]), Number(match[2]), Number(match[3])]
    : undefined;
};

const compare = (a: Version, b: Version): number =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function bounds(range: string): { min: Version; below?: Version } | undefined {
  const form = range.match(/^(\^|~|>=)?(\d+\.\d+\.\d+)$/);
  if (!form) return undefined;
  const base = parse(form[2]);
  if (!base) return undefined;
  switch (form[1]) {
    case ">=":
      return { min: base };
    case "~":
      return { min: base, below: [base[0], base[1] + 1, 0] };
    case "^":
      if (base[0] > 0) return { min: base, below: [base[0] + 1, 0, 0] };
      return {
        min: base,
        below: base[1] > 0 ? [0, base[1] + 1, 0] : [0, 0, base[2] + 1],
      };
    default:
      return { min: base, below: [base[0], base[1], base[2] + 1] };
  }
}

export const isValidVersionRange = (range: string): boolean =>
  bounds(range) !== undefined;

export function satisfiesVersion(range: string, version: string): boolean {
  const limits = bounds(range);
  const current = parse(version);
  if (!limits || !current) return false;
  return (
    compare(current, limits.min) >= 0 &&
    (!limits.below || compare(current, limits.below) < 0)
  );
}
