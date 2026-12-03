// 003: RF-9.H1, RF-9.F1 (directive), RF-10.H1, RF-10.E1 (export convention), RF-11.H1, RF-11.F1 (import), RF-12.H1, RF-12.E1 (call), RF-13.E1 (every requirement), RF-14.H1.
import type { RequiredCodeRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

import { ANALYZABLE } from "./analyzable.js";
import { exportMatches, nameMatches, wildcard } from "./code-names.js";
import type { RuleContext } from "./context.js";
import { buildFinding } from "./finding.js";

export async function evaluateRequiredCode(
  rule: RequiredCodeRule,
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
    const report = (
      line: number,
      message: string,
      hint: string,
      fileLevel = false
    ) =>
      findings.push(
        buildFinding(rule, { file, line, message, hint }, { fileLevel })
      );
    const { directive, exports, import: imports, call } = rule.require;

    if (
      directive !== undefined &&
      !facts.directives.some(d => d.value === directive)
    ) {
      report(
        1,
        `Falta la directiva "${directive}"`,
        `Añádela como primera sentencia del archivo (regla ${rule.id}).`,
        true
      );
    }
    if (exports !== undefined) {
      for (const exported of facts.exports) {
        if (
          exported.kind !== "star" &&
          !exportMatches(exports, exported.name)
        ) {
          report(
            exported.line,
            `El export ${exported.name} no cumple ${exports}`,
            `Los exports deben cumplir ${exports}.`
          );
        }
      }
    }
    for (const module of imports ?? []) {
      // RF-11.H1: the module is compared as text with wildcards, so `./*` and long patterns behave and never throw.
      if (!facts.imports.some(i => wildcard(module, i.specifier))) {
        report(
          1,
          `Falta importar ${module}`,
          `El archivo debe importar ${module} (regla ${rule.id}).`,
          true
        );
      }
    }
    for (const name of call ?? []) {
      if (!facts.calls.some(c => nameMatches(name, c.name))) {
        report(
          1,
          `Falta llamar a ${name}`,
          `El archivo debe llamar a ${name} (regla ${rule.id}).`,
          true
        );
      }
    }
  }
  return findings;
}
