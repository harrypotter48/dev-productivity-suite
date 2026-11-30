// 002: RF-1.H1, RF-2.H1 (message and hint overrides), RF-3.H1, RF-3.E1 (adr only when declared).
import type { RuleBase } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

export interface FindingParts {
  file: string;
  line: number;
  message: string;
  hint: string;
}

export function buildFinding(rule: RuleBase, parts: FindingParts): Finding {
  const finding: Finding = {
    rule: rule.id,
    severity: rule.severity,
    file: parts.file,
    line: parts.line,
    message: rule.message ?? parts.message,
    hint: rule.hint ?? parts.hint,
  };
  if (rule.adr !== undefined) finding.adr = rule.adr;
  return finding;
}
