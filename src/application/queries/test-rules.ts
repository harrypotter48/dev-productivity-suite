// 006: RF-18.H1, RF-18.E1, RF-18.F1 (cases of a rule), RF-18.S1 (virtual files only), INV-3.
import type { ConfigScope } from "../../domain/entities/CheckConfig.js";

import { runCheck, type CheckPorts } from "./run-check.js";

export interface RuleTestOutcome {
  rule: string;
  layer: string;
  name: string;
  ok: boolean;
  diff?: string;
}

export interface OffRuleWithCases {
  rule: string;
  layer: string;
  cases: number;
}

/** 008: RF-8.H1, RF-8.E1 — an `off` rule keeps its cases, but they do not run; say so instead of omitting them in silence. */
export function offRulesWithCases(
  scopes: readonly ConfigScope[]
): OffRuleWithCases[] {
  const found: OffRuleWithCases[] = [];
  for (const scope of scopes) {
    for (const { rule, layer } of scope.rules) {
      const cases = rule.tests?.length ?? 0;
      if (rule.off && cases > 0) found.push({ rule: rule.id, layer, cases });
    }
  }
  return found;
}

export async function runRuleTests(
  scopes: readonly ConfigScope[],
  makePorts: (files: Record<string, string>) => CheckPorts
): Promise<RuleTestOutcome[]> {
  const outcomes: RuleTestOutcome[] = [];
  for (const scope of scopes) {
    for (const { rule, layer } of scope.rules) {
      if (rule.off) continue;
      for (const testCase of rule.tests ?? []) {
        const base = { rule: rule.id, layer, name: testCase.name };
        try {
          // The rule runs alone on the virtual repository of the case; its own tests and disabled state do not apply.
          const alone = { ...rule, tests: undefined, off: undefined };
          const result = await runCheck(
            makePorts(testCase.files),
            { schema: 1, rules: [alone] },
            "/virtual",
            { today: "1970-01-01" }
          );
          const unmatched = [...result.findings];
          const missing: string[] = [];
          for (const expected of testCase.expect) {
            const at = unmatched.findIndex(
              f =>
                f.file === expected.file &&
                (expected.line === undefined || f.line === expected.line)
            );
            if (at < 0)
              missing.push(
                expected.line === undefined
                  ? expected.file
                  : `${expected.file}:${expected.line}`
              );
            else unmatched.splice(at, 1);
          }
          if (missing.length === 0 && unmatched.length === 0)
            outcomes.push({ ...base, ok: true });
          else {
            const extra = unmatched.map(f => `${f.file}:${f.line}`);
            outcomes.push({
              ...base,
              ok: false,
              diff: `esperado ${testCase.expect.length} hallazgo(s), obtenido ${result.findings.length}${missing.length ? `; faltan: ${missing.join(", ")}` : ""}${extra.length ? `; sobran: ${extra.join(", ")}` : ""}`,
            });
          }
        } catch (error) {
          outcomes.push({
            ...base,
            ok: false,
            diff: `la regla falló: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }
    }
  }
  return outcomes;
}
