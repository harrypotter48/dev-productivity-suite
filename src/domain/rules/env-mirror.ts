// 004: RF-10.H1, RF-10.E1, RF-10.F1 (mirror differs from the manifest), RF-10.S1 (never executed), RF-11.H1 (mirror is required).
import type { EnvMirrorRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

import type { RuleContext } from "./context.js";
import { buildFinding } from "./finding.js";

export async function evaluateEnvMirror(
  rule: EnvMirrorRule,
  ctx: RuleContext
): Promise<Finding[]> {
  if (!rule.mirror)
    throw new Error(
      `La regla ${rule.id} (env-mirror) necesita el campo mirror`
    );
  const manifest = (await ctx.readFile(rule.manifest)).replace(/\r\n/g, "\n");
  await ctx.readFile(rule.mirror.file);
  const analysis = await ctx.analyze(rule.mirror.file);
  if (analysis.error !== undefined) return [];
  const literal = analysis.facts.exportedLiterals?.find(
    item => item.name === rule.mirror?.exportName
  )?.text;
  if (literal !== undefined && literal === manifest) return [];
  return [
    buildFinding(
      rule,
      {
        file: rule.mirror.file,
        line: 1,
        // RF-2.F1: the manifest is named with its path from the root.
        message: `El export ${rule.mirror.exportName} difiere de ${ctx.show?.(rule.manifest) ?? rule.manifest}`,
        hint: `Regenera ${rule.mirror.file} desde ${rule.manifest}.`,
      },
      { fileLevel: true }
    ),
  ];
}
