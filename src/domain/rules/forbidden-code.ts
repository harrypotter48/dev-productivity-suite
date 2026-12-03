// 003: RF-1.H1, RF-2.H1, RF-3.H1 (forbidden call, new and member), RF-5.H1 (directive), RF-6.H1 (export star/default), RF-7.H1, RF-7.E1 (one finding per occurrence and kind), RF-14.H1.
import type { ForbiddenCodeRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";
import type { NamedFact } from "../ports/CodeAnalyzer.js";

import { ANALYZABLE } from "./analyzable.js";
import { nameMatches } from "./code-names.js";
import type { RuleContext } from "./context.js";
import { buildFinding } from "./finding.js";

export async function evaluateForbiddenCode(
  rule: ForbiddenCodeRule,
  ctx: RuleContext
): Promise<Finding[]> {
  const included = ctx.matcher.compile(rule.include);
  const excluded = ctx.matcher.compile(rule.exclude);
  const findings: Finding[] = [];
  for (const file of ctx.files) {
    if (!ANALYZABLE.test(file) || !included(file) || excluded(file)) continue;
    const analysis = await ctx.analyze(file);
    if (analysis.error !== undefined) continue;
    const facts = analysis.facts;
    const report = (line: number, message: string, hint: string) =>
      findings.push(buildFinding(rule, { file, line, message, hint }));

    const byName = (
      label: string,
      patterns: string[] | undefined,
      list: NamedFact[]
    ) => {
      if (!patterns) return;
      for (const fact of list) {
        if (patterns.some(pattern => nameMatches(pattern, fact.name))) {
          report(
            fact.line,
            `${label}: ${fact.name}`,
            `Prohibido por la regla ${rule.id}: ${patterns.join(", ")}`
          );
        }
      }
    };
    byName("Llamada prohibida", rule.forbid.call, facts.calls);
    byName("new prohibido", rule.forbid.new, facts.news);
    byName("Acceso prohibido", rule.forbid.member, facts.members);

    for (const directive of facts.directives) {
      if (rule.forbid.directive?.includes(directive.value)) {
        report(
          directive.line,
          `Directiva prohibida: "${directive.value}"`,
          `Directivas prohibidas: ${rule.forbid.directive.join(", ")}`
        );
      }
    }
    for (const exported of facts.exports) {
      if (exported.kind === "star" && rule.forbid.export?.includes("star")) {
        report(
          exported.line,
          "export * prohibido",
          "Exporta los nombres de forma explícita."
        );
      } else if (
        exported.kind === "default" &&
        rule.forbid.export?.includes("default")
      ) {
        report(
          exported.line,
          "export default prohibido",
          "Usa exports con nombre."
        );
      }
    }
  }
  return findings;
}
