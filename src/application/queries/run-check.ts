// 001: RF-14.H1 (stable order), RF-10.H1 and RF-11.H1 (exit from blockers), INV-2 (deterministic).
import type { CheckConfig } from "../../domain/entities/CheckConfig.js";
import {
  SEVERITIES,
  type CheckSummary,
  type Finding,
} from "../../domain/entities/Finding.js";
import type { PathMatcher } from "../../domain/ports/PathMatcher.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import { evaluateFileNaming } from "../../domain/rules/file-naming.js";

export interface CheckPorts {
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
  const findings = config.rules
    .flatMap(rule => evaluateFileNaming(rule, files, ports.matcher))
    .sort(
      (a, b) =>
        compare(a.file, b.file) || a.line - b.line || compare(a.rule, b.rule)
    );
  const summary = Object.fromEntries(
    SEVERITIES.map(s => [s, 0])
  ) as CheckSummary;
  for (const finding of findings) summary[finding.severity] += 1;
  return { findings, summary, exitCode: summary.blocker > 0 ? 1 : 0 };
}
