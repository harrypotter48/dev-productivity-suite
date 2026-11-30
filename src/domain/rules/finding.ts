// 002: RF-1.H1, RF-2.H1 (message and hint overrides), RF-3.H1, RF-3.E1 (adr only when declared).
import type { RuleBase } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

export interface FindingParts {
  file: string;
  line: number;
  message: string;
  hint: string;
}

// 005: RF-13.H1, RF-13.E1 — a finding without its own line (a file or a folder) is marked here, not in the JSON contract.
const fileLevelFindings = new WeakSet<Finding>();
export const markFileLevel = (finding: Finding): Finding => {
  fileLevelFindings.add(finding);
  return finding;
};
export const isFileLevel = (finding: Finding): boolean =>
  fileLevelFindings.has(finding);

export function buildFinding(
  rule: RuleBase,
  parts: FindingParts,
  options: { fileLevel?: boolean } = {}
): Finding {
  const finding: Finding = {
    rule: rule.id,
    severity: rule.severity,
    file: parts.file,
    line: parts.line,
    message: rule.message ?? parts.message,
    hint: rule.hint ?? parts.hint,
  };
  if (rule.adr !== undefined) finding.adr = rule.adr;
  // RF-13.E1: rules mark the findings that have no line of their own.
  if (options.fileLevel) markFileLevel(finding);
  return finding;
}
