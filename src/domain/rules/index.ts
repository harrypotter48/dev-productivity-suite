// 002: RF-15.H1 (every type reports with its rule severity), RF-13.E1 (shared context).
import type { Rule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";
import type { RuleContext } from "./context.js";
import { evaluateFileNaming } from "./file-naming.js";
import { evaluateFolderStructure } from "./folder-structure.js";
import { evaluateForbiddenCode } from "./forbidden-code.js";
import { evaluateImportBoundaries } from "./import-boundaries.js";
import { evaluateRequiredCode } from "./required-code.js";

export async function evaluateRule(
  rule: Rule,
  ctx: RuleContext
): Promise<Finding[]> {
  switch (rule.type) {
    case "file-naming":
      return evaluateFileNaming(rule, ctx.files, ctx.matcher);
    case "folder-structure":
      return evaluateFolderStructure(rule, ctx.files, ctx.matcher);
    case "import-boundaries":
      return evaluateImportBoundaries(rule, ctx);
    // RF-17.H1: the new types report through the same builder and severity.
    case "forbidden-code":
      return evaluateForbiddenCode(rule, ctx);
    case "required-code":
      return evaluateRequiredCode(rule, ctx);
  }
}
