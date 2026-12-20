// 009-cdk-template: RF-5.H1, RF-5.E1, RF-6.H1, RF-6.E1, RF-6.F1, INV-4 — synthesizes the app and turns every failure into a blocking finding, never a pass (INV-4).
import type { CdkTemplateRule } from "../../entities/CheckConfig.js";
import type { Finding } from "../../entities/Finding.js";
import type { RuleContext } from "../context.js";
import { buildFinding } from "../finding.js";

import { analyzeTemplates } from "./analyze.js";

export const DEFAULT_SYNTH = "npx cdk synth --quiet";

export async function evaluateCdkTemplate(
  rule: CdkTemplateRule,
  ctx: RuleContext
): Promise<Finding[]> {
  const fail = (message: string): Finding[] => [
    buildFinding(
      rule,
      {
        file: "cdk.json",
        line: 1,
        message,
        hint: "Corrige la causa y vuelve a ejecutar: sin análisis la regla nunca da un resultado correcto.",
      },
      { fileLevel: true }
    ),
  ];
  if (!ctx.fileSet.has("cdk.json")) {
    return fail(
      "No hay cdk.json en el proyecto: la regla cdk-template no pudo sintetizar la app CDK"
    );
  }
  if (!ctx.synth) {
    return fail(
      "La regla cdk-template no pudo correr: no hay un ejecutor de la síntesis"
    );
  }
  const root = ctx.scopeDir ? `${ctx.root}/${ctx.scopeDir}` : ctx.root;
  let result;
  try {
    result = await ctx.synth.synth({
      root,
      command: rule.synth ?? DEFAULT_SYNTH,
      timeoutMs: rule.timeout * 1000,
    });
  } catch (error) {
    return fail(
      `No se pudo sintetizar la app CDK: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  if (!result.ok) {
    return fail(`No se pudo sintetizar la app CDK: ${result.cause}`);
  }
  return analyzeTemplates(result.templates, rule);
}
