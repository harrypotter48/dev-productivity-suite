// 006: RF-14.H1, RF-14.E1 — the rules that govern one directory, the nearest layer winning per id.
import type { ConfigScope } from "../../domain/entities/CheckConfig.js";

export interface EffectiveRuleView {
  id: string;
  type: string;
  /** `off` when the rule is disabled. */
  severity: string;
  layer: string;
  /** 008: the layer that declared the downgrade, only when it differs from `layer`. */
  severityLayer?: string;
  reason?: string;
  until?: string;
}

export function effectiveRulesFor(
  scopes: readonly ConfigScope[],
  dir: string
): EffectiveRuleView[] {
  const byId = new Map<string, EffectiveRuleView>();
  const governing = scopes
    .filter(
      scope =>
        scope.dir === "" || dir === scope.dir || dir.startsWith(`${scope.dir}/`)
    )
    .sort(
      (a, b) =>
        a.dir.split("/").filter(Boolean).length -
        b.dir.split("/").filter(Boolean).length
    );
  for (const scope of governing) {
    const relative =
      scope.dir === ""
        ? dir
        : dir === scope.dir
          ? ""
          : dir.slice(scope.dir.length + 1);
    for (const { rule, layer, severityLayer, shadowedDirs } of scope.rules) {
      if (
        shadowedDirs.some(
          shadowed =>
            relative === shadowed || relative.startsWith(`${shadowed}/`)
        )
      )
        continue;
      byId.set(rule.id, {
        id: rule.id,
        type: rule.type,
        severity: rule.off ? "off" : rule.severity,
        layer,
        // RF-9.H1, RF-9.E1: the layer of the downgrade, only when it differs.
        ...(severityLayer !== undefined && severityLayer !== layer
          ? { severityLayer }
          : {}),
        ...(rule.reason === undefined ? {} : { reason: rule.reason }),
        ...(rule.until === undefined ? {} : { until: rule.until }),
      });
    }
  }
  return [...byId.values()].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  );
}
