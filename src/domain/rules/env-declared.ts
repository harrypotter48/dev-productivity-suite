// 004: RF-7.H1, RF-7.E1 (variables read but not declared), RF-8.H1 (what is ignored), RF-9.H1, RF-9.E1 (manifest rows).
import type { EnvDeclaredRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

import type { RuleContext } from "./context.js";
import { ENV_NAME } from "./env/manifest.js";
import { environmentSourceFiles, loadManifest } from "./env/shared.js";
import { buildFinding } from "./finding.js";

export async function evaluateEnvDeclared(
  rule: EnvDeclaredRule,
  ctx: RuleContext
): Promise<Finding[]> {
  const { entries, problems } = await loadManifest(rule, ctx);
  const findings: Finding[] = problems.map(problem =>
    buildFinding(rule, {
      file: rule.manifest,
      line: problem.line,
      message: problem.message,
      hint: "Corrige la fila del manifiesto.",
    })
  );
  const declared = new Set(entries.map(entry => entry.name));
  for (const file of environmentSourceFiles(rule, ctx)) {
    const analysis = await ctx.analyze(file);
    if (analysis.error !== undefined) continue;
    const facts = analysis.facts;
    const reads: Array<{ name: string; line: number }> = [];
    for (const member of facts.members) {
      const name = member.name.startsWith("process.env.")
        ? member.name.slice("process.env.".length)
        : undefined;
      if (name !== undefined && ENV_NAME.test(name))
        reads.push({ name, line: member.line });
    }
    for (const read of facts.envDestructures ?? [])
      if (ENV_NAME.test(read.name)) reads.push(read);
    for (const call of facts.stringCalls ?? []) {
      if (rule.readers.includes(call.name) && ENV_NAME.test(call.arg))
        reads.push({ name: call.arg, line: call.line });
    }
    const reported = new Set<string>();
    for (const read of reads.sort((a, b) => a.line - b.line)) {
      if (declared.has(read.name) || reported.has(read.name)) continue;
      reported.add(read.name);
      findings.push(
        buildFinding(rule, {
          file,
          line: read.line,
          // RF-2.F1: the manifest is named with its path from the root.
          message: `La variable ${read.name} se lee pero no está declarada en ${ctx.show?.(rule.manifest) ?? rule.manifest}`,
          hint: `Declara ${read.name} en ${ctx.show?.(rule.manifest) ?? rule.manifest}.`,
        })
      );
    }
  }
  return findings;
}
