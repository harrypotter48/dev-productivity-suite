// 006: RF-3.H1, RF-3.E1 (root and packages), RF-4.H1, RF-4.E1, RF-4.F1 (replace by id), RF-5.H1, RF-5.E1 (off), RF-8.H1 (layer order), RF-10.E1 (severity travels with its reason).
export interface RawRule {
  id: string;
  [key: string]: unknown;
}

export interface ConfigDocument {
  /** Directory of the config relative to the repository root; `""` is the root. */
  dir: string;
  file: string;
  /** From the least to the most specific: presets in `extends` order, then the config's own rules. */
  layers: Array<{ origin: string; file?: string; rules: RawRule[] }>;
}

export interface MergedRule {
  raw: RawRule;
  layer: string;
  /** 008: the layer that declared the effective `severity` (and its `reason`); `layer` is the last one that touched the rule. */
  severityLayer: string;
  shadowedDirs: string[];
}

export interface MergedScope {
  dir: string;
  file: string;
  rules: MergedRule[];
}

interface Entry {
  raw: RawRule;
  layer: string;
  severityLayer: string;
  file: string;
}

const insideOrEqual = (dir: string, parent: string): boolean =>
  parent === "" || dir === parent || dir.startsWith(`${parent}/`);

/** Field by field; the severity, its reason and its until are one decision and travel together (RF-10.E1). */
function mergeRaw(low: RawRule, high: RawRule): RawRule {
  const base: RawRule = { ...low };
  // A definition brings its own test cases: the ones of the replaced rule describe another definition and are not inherited.
  delete base.tests;
  if ("severity" in high) {
    delete base.reason;
    delete base.until;
  }
  return { ...base, ...high };
}

export function mergeLayers(docs: readonly ConfigDocument[]): {
  scopes: MergedScope[];
  errors: string[];
} {
  const errors: string[] = [];
  const sorted = [...docs].sort(
    (a, b) =>
      a.dir.split("/").filter(Boolean).length -
        b.dir.split("/").filter(Boolean).length || (a.dir < b.dir ? -1 : 1)
  );
  const effective = new Map<string, Map<string, Entry>>();
  const own = new Map<string, Map<string, Entry>>();

  for (const doc of sorted) {
    const parent = sorted
      .filter(
        other =>
          other !== doc &&
          other.dir !== doc.dir &&
          insideOrEqual(doc.dir, other.dir)
      )
      .sort((a, b) => b.dir.length - a.dir.length)[0];
    const inherited = parent
      ? (effective.get(parent.dir) ?? new Map<string, Entry>())
      : new Map<string, Entry>();
    const mine = new Map<string, Entry>();
    for (const layer of doc.layers) {
      const seen = new Set<string>();
      for (const raw of layer.rules) {
        // RF-19: an id repeated inside one config or preset is an error, never a silent merge.
        if (typeof raw.id === "string") {
          // RF-19.F1
          if (seen.has(raw.id)) {
            errors.push(
              `${layer.file ?? doc.file}: el id ${JSON.stringify(raw.id)} está duplicado`
            );
            continue;
          }
          seen.add(raw.id);
        }
        const previous = mine.get(raw.id) ?? inherited.get(raw.id);
        const file = layer.file ?? doc.file;
        if (
          previous &&
          typeof previous.raw.type === "string" &&
          typeof raw.type === "string" &&
          previous.raw.type !== raw.type
        ) {
          errors.push(
            `La regla ${raw.id} cambia de tipo: ${previous.raw.type} (${previous.file}) frente a ${raw.type} (${file})`
          );
          continue;
        }
        mine.set(raw.id, {
          raw: previous ? mergeRaw(previous.raw, raw) : raw,
          layer: layer.origin,
          // 008: RF-9.H1, RF-9.E1 — the severity and its reason travel together, so does the layer that declared them.
          severityLayer:
            "severity" in raw || "reason" in raw || !previous
              ? layer.origin
              : previous.severityLayer,
          file,
        });
      }
    }
    own.set(doc.dir, mine);
    effective.set(doc.dir, new Map([...inherited, ...mine]));
  }

  const scopes: MergedScope[] = sorted.map(doc => ({
    dir: doc.dir,
    file: doc.file,
    rules: [...(own.get(doc.dir) ?? [])].map(([id, entry]) => ({
      raw: entry.raw,
      layer: entry.layer,
      severityLayer: entry.severityLayer,
      shadowedDirs: sorted
        .filter(
          other =>
            other.dir !== doc.dir &&
            other.dir !== "" &&
            insideOrEqual(other.dir, doc.dir) &&
            own.get(other.dir)?.has(id)
        )
        .map(other =>
          doc.dir === "" ? other.dir : other.dir.slice(doc.dir.length + 1)
        ),
    })),
  }));
  return { scopes, errors };
}
