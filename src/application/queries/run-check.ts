// 001: RF-14.H1 (stable order), RF-10.H1 and RF-11.H1 (exit from blockers), INV-2 (deterministic).
// 002: RF-15.H1 (dispatch by type), RF-13.H1 (parse-error findings), D7 (message tie-break).
import type { CheckConfig } from "../../domain/entities/CheckConfig.js";
import {
  SEVERITIES,
  type CheckSummary,
  type Finding,
  type Notice,
} from "../../domain/entities/Finding.js";
import type { FileChange } from "../../domain/ports/RepositoryChanges.js";
import type { PathMatcher } from "../../domain/ports/PathMatcher.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import {
  createRuleContext,
  type RuleContextPorts,
} from "../../domain/rules/context.js";
import { evaluateRule } from "../../domain/rules/index.js";
import { applyAdoption } from "./adoption.js";
import { isChanged, isIntroduced } from "./introduced.js";

export interface CheckPorts extends RuleContextPorts {
  files: RepositoryFiles;
  matcher: PathMatcher;
}

export interface CheckResult {
  findings: Finding[];
  summary: CheckSummary;
  exitCode: 0 | 1;
  /** 005: downgrades, ignores and ready-to-raise rules; never counted and never change the exit. */
  notices: Notice[];
  /** 005: only with --base. */
  introducedSummary?: { introduced: CheckSummary; preexisting: CheckSummary };
}

export interface RunOptions {
  /** Today as YYYY-MM-DD; injectable so `until` can be tested (D6). */
  today?: string;
  /** Files changed since the base, with their added lines (--changed and --base). */
  changes?: ReadonlyMap<string, FileChange>;
  /** --base: mark every finding as introduced or pre-existing and block only on introduced blockers. */
  introduce?: boolean;
  /** --changed: report only the findings of changed files. */
  onlyChanged?: boolean;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const zeros = (): CheckSummary =>
  Object.fromEntries(SEVERITIES.map(s => [s, 0])) as CheckSummary;

function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export async function runCheck(
  ports: CheckPorts,
  config: CheckConfig,
  root: string,
  options: RunOptions = {}
): Promise<CheckResult> {
  const files = await ports.files.list(root);
  const ctx = createRuleContext(ports, root, files);
  // RF-15.H1: every rule type is evaluated with the severity of its rule.
  const findings: Finding[] = [];
  for (const rule of config.rules)
    findings.push(...(await evaluateRule(rule, ctx)));
  findings.push(...ctx.parseErrorFindings());

  // 005: RF-6.H1 ignores and RF-3.H1 notices come from the complete result, before --changed filters it (RF-11.H1).
  const { visible, notices } = applyAdoption(
    config.rules,
    findings,
    ports.matcher,
    options.today ?? localToday()
  );
  const shown: Finding[] = [];
  for (const finding of visible) {
    const changes = options.changes;
    if (changes && options.onlyChanged && !isChanged(finding, changes))
      continue;
    shown.push(
      changes && options.introduce
        ? { ...finding, introduced: isIntroduced(finding, changes) }
        : finding
    );
  }
  shown.sort(
    (a, b) =>
      compare(a.file, b.file) ||
      a.line - b.line ||
      compare(a.rule, b.rule) ||
      compare(a.message, b.message)
  );
  const summary = zeros();
  for (const finding of shown) summary[finding.severity] += 1;
  if (!options.introduce) {
    return {
      findings: shown,
      summary,
      exitCode: summary.blocker > 0 ? 1 : 0,
      notices,
    };
  }
  // RF-15.H1: only an introduced blocker blocks; the pre-existing ones are reported and counted apart.
  const introduced = zeros();
  const preexisting = zeros();
  for (const finding of shown)
    (finding.introduced ? introduced : preexisting)[finding.severity] += 1;
  return {
    findings: shown,
    summary,
    exitCode: introduced.blocker > 0 ? 1 : 0,
    notices,
    introducedSummary: { introduced, preexisting },
  };
}
