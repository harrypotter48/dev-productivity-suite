// 001: RF-14.H1 (stable order), RF-10.H1 and RF-11.H1 (exit from blockers), INV-2 (deterministic).
// 002: RF-15.H1 (dispatch by type), RF-13.H1 (parse-error findings), D7 (message tie-break).
import type { CheckConfig } from "../../domain/entities/CheckConfig.js";
import {
  SEVERITIES,
  type CheckSummary,
  type Finding,
} from "../../domain/entities/Finding.js";
import type { PathMatcher } from "../../domain/ports/PathMatcher.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import {
  createRuleContext,
  type RuleContextPorts,
} from "../../domain/rules/context.js";
import { evaluateRule } from "../../domain/rules/index.js";

export interface CheckPorts extends RuleContextPorts {
  files: RepositoryFiles;
  matcher: PathMatcher;
}

export interface CheckResult {
  findings: Finding[];
  summary: CheckSummary;
  exitCode: 0 | 1;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export async function runCheck(
  ports: CheckPorts,
  config: CheckConfig,
  root: string
): Promise<CheckResult> {
  const files = await ports.files.list(root);
  const ctx = createRuleContext(ports, root, files);
  // RF-15.H1: every rule type is evaluated with the severity of its rule.
  const findings: Finding[] = [];
  for (const rule of config.rules)
    findings.push(...(await evaluateRule(rule, ctx)));
  findings.push(...ctx.parseErrorFindings());
  findings.sort(
    (a, b) =>
      compare(a.file, b.file) ||
      a.line - b.line ||
      compare(a.rule, b.rule) ||
      compare(a.message, b.message)
  );
  const summary = Object.fromEntries(
    SEVERITIES.map(s => [s, 0])
  ) as CheckSummary;
  for (const finding of findings) summary[finding.severity] += 1;
  return { findings, summary, exitCode: summary.blocker > 0 ? 1 : 0 };
}
