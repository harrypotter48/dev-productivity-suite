// 001: RF-6.H1, RF-6.E1, RF-6.F1 (name vs patterns), RF-7.H1, RF-7.E1 (exclude wins).
import type { FileNamingRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";
import type { PathMatcher } from "../ports/PathMatcher.js";

import { buildFinding } from "./finding.js";

export function evaluateFileNaming(
  rule: FileNamingRule,
  files: readonly string[],
  matcher: PathMatcher
): Finding[] {
  const included = matcher.compile(rule.include);
  const excluded = matcher.compile(rule.exclude);
  const accepted = matcher.compile(rule.patterns);
  const hint = `Patrones aceptados: ${rule.patterns.join(", ")}`;
  const findings: Finding[] = [];
  for (const file of files) {
    if (!included(file) || excluded(file)) continue;
    const name = file.slice(file.lastIndexOf("/") + 1);
    if (accepted(name)) continue;
    findings.push(
      buildFinding(
        rule,
        {
          file,
          line: 1,
          message: `El nombre ${name} no cumple la regla ${rule.id}.`,
          hint,
        },
        { fileLevel: true }
      )
    );
  }
  return findings;
}
