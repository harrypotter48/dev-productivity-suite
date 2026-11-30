// 002: RF-7.H1, RF-7.E1 (forbidden imports), RF-10.H1, RF-10.E1, RF-10.F1 (targets), RF-11.H1, RF-11.E1 (except), RF-12.H1, RF-12.E1 (extensions), RF-13.H1.
import type { ImportBoundariesRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";
import type { Resolution } from "../ports/ModuleResolver.js";
import type { PathPredicate } from "../ports/PathMatcher.js";
import type { RuleContext } from "./context.js";
import { buildFinding } from "./finding.js";

const ANALYZABLE = /\.(?:tsx?|jsx?|mjs|cjs)$/;

function matchesTarget(
  patterns: PathPredicate,
  target: Resolution,
  specifier: string
): boolean {
  return target.kind === "path"
    ? patterns(target.path)
    : patterns(specifier) || patterns(target.name);
}

export async function evaluateImportBoundaries(
  rule: ImportBoundariesRule,
  ctx: RuleContext
): Promise<Finding[]> {
  const from = ctx.matcher.compile(rule.from);
  const to = ctx.matcher.compile(rule.to);
  const except = ctx.matcher.compile(rule.except);
  const excluded = ctx.matcher.compile(rule.exclude);
  const hint = `Destinos prohibidos: ${rule.to.join(", ")}`;
  const findings: Finding[] = [];
  for (const file of ctx.files) {
    // An excepted origin is not analyzed at all, so its syntax cannot raise a parse-error.
    if (!ANALYZABLE.test(file) || !from(file) || excluded(file) || except(file))
      continue;
    const parsed = await ctx.parse(file);
    if (parsed.error !== undefined) continue;
    for (const imported of parsed.imports) {
      const target = await ctx.resolver.resolve(
        ctx.root,
        file,
        imported.specifier,
        ctx.fileSet
      );
      if (
        matchesTarget(except, target, imported.specifier) ||
        !matchesTarget(to, target, imported.specifier)
      )
        continue;
      findings.push(
        buildFinding(rule, {
          file,
          line: imported.line,
          message: `El archivo importa ${imported.specifier}, prohibido por la regla ${rule.id}.`,
          hint,
        })
      );
    }
  }
  return findings;
}
