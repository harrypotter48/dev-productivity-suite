// 002: RF-15.H1 (every type reports with its rule severity), RF-13.E1 (shared context).
import type { Rule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

import type { RuleContext } from "./context.js";
import { evaluateCdkTemplate } from "./cdk-template/index.js";
import { evaluateEnvDeclared } from "./env-declared.js";
import { evaluateEnvDelivery } from "./env-delivery.js";
import { evaluateEnvMirror } from "./env-mirror.js";
import { evaluateEnvSecrets } from "./env-secrets.js";
import { evaluateFileNaming } from "./file-naming.js";
import { evaluateFolderStructure } from "./folder-structure.js";
import { evaluateForbiddenCode } from "./forbidden-code.js";
import { evaluateImportBoundaries } from "./import-boundaries.js";
import { evaluateRequiredCode } from "./required-code.js";
import { evaluateWorkspaceDeps } from "./workspace-deps.js";

export async function evaluateRule(
  rule: Rule,
  ctx: RuleContext
): Promise<Finding[]> {
  switch (rule.type) {
    case "file-naming":
      return evaluateFileNaming(rule, ctx.files, ctx.matcher);
    case "folder-structure":
      return evaluateFolderStructure(rule, ctx.files, ctx.matcher, ctx.show);
    case "import-boundaries":
      return evaluateImportBoundaries(rule, ctx);
    // RF-17.H1: the new types report through the same builder and severity.
    case "forbidden-code":
      return evaluateForbiddenCode(rule, ctx);
    case "required-code":
      return evaluateRequiredCode(rule, ctx);
    // RF-18.H1, RF-18.E1: integrated rules report through the same builder, severity and exit code.
    case "workspace-deps":
      return evaluateWorkspaceDeps(rule, ctx);
    case "env-declared":
      return evaluateEnvDeclared(rule, ctx);
    case "env-mirror":
      return evaluateEnvMirror(rule, ctx);
    case "env-delivery":
      return evaluateEnvDelivery(rule, ctx);
    case "env-secrets":
      return evaluateEnvSecrets(rule, ctx);
    // 009: RF-6.H1 — the first rule that runs a command (through a port).
    case "cdk-template":
      return evaluateCdkTemplate(rule, ctx);
  }
}
