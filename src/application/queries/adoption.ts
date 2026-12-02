// 005: RF-3.H1, RF-3.F1 (downgrade notice), RF-4.H1, RF-4.E1 (expired), RF-5.H1, RF-5.E1 (ready to raise), RF-6.H1, RF-6.S1 (ignore), RF-7.H1, RF-7.E1 (ignore notices), INV-5.
import type { Rule } from "../../domain/entities/CheckConfig.js";
import type { Finding, Notice } from "../../domain/entities/Finding.js";
import type { PathMatcher } from "../../domain/ports/PathMatcher.js";

export interface AdoptionResult {
  visible: Finding[];
  notices: Notice[];
}

/** Hides what an `ignore` covers and reports every downgrade and every ignore; findings keep their identity. */
export function applyAdoption(
  rules: readonly Rule[],
  findings: readonly Finding[],
  matcher: PathMatcher,
  today: string
): AdoptionResult {
  const hidden = new Set<Finding>();
  const incomplete = findings.some(f => f.rule === "parse-error");
  const notices: Notice[] = [];
  for (const rule of rules) {
    const own = findings.filter(f => f.rule === rule.id);
    const counts = (rule.ignore ?? []).map(entry => {
      const matches = matcher.compile(entry.files);
      let count = 0;
      for (const finding of own) {
        if (!hidden.has(finding) && matches(finding.file)) {
          hidden.add(finding);
          count += 1;
        }
      }
      return count;
    });
    const visibleOwn = own.filter(f => !hidden.has(f)).length;

    // 006: RF-5.H1 — a disabled rule is never evaluated; it still says so on every run (INV-5).
    if (rule.off) {
      const reason = rule.reason ?? "";
      notices.push({
        kind: "downgrade",
        rule: rule.id,
        from: "blocker",
        to: "off",
        reason,
        message: `La regla ${rule.id} está apagada: ${reason}`,
      });
    } else if (rule.severity !== "blocker") {
      const reason = rule.reason ?? "";
      const until = rule.until;
      notices.push({
        kind: "downgrade",
        rule: rule.id,
        from: "blocker",
        to: rule.severity,
        reason,
        ...(until === undefined ? {} : { until }),
        message: `La regla ${rule.id} está rebajada de blocker a ${rule.severity}: ${reason}${until ? ` (hasta ${until})` : ""}`,
      });
      if (until !== undefined && until < today) {
        notices.push({
          kind: "expired",
          rule: rule.id,
          reason,
          until,
          message: `La rebaja de ${rule.id} venció el ${until}: ${reason}`,
        });
      }
      // A file that could not be analyzed may still break the rule, so an incomplete run never suggests raising it.
      if (visibleOwn === 0 && !incomplete) {
        notices.push({
          kind: "ready-to-raise",
          rule: rule.id,
          message: `La regla ${rule.id} no tiene hallazgos: puede volver a blocker`,
        });
      }
    }
    (rule.ignore ?? []).forEach((entry, i) => {
      notices.push(
        counts[i] > 0
          ? {
              kind: "ignore",
              rule: rule.id,
              reason: entry.reason,
              count: counts[i],
              message: `${counts[i]} hallazgo(s) de ${rule.id} ocultos por un ignore: ${entry.reason}`,
            }
          : {
              kind: "ignore-unused",
              rule: rule.id,
              reason: entry.reason,
              message: `Un ignore de ${rule.id} no oculta nada: ${entry.reason}`,
            }
      );
    });
  }
  return { visible: findings.filter(f => !hidden.has(f)), notices };
}
