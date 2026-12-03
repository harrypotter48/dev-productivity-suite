// 004: RF-7.H1, RF-8.H1 — source files read by the environment rules, and the manifest shared by every env-* rule.
import type { EnvConfig } from "../../entities/CheckConfig.js";
import { ANALYZABLE } from "../analyzable.js";
import type { RuleContext } from "../context.js";

import { parseManifest } from "./manifest.js";

export async function loadManifest(rule: EnvConfig, ctx: RuleContext) {
  return parseManifest(await ctx.readFile(rule.manifest), rule);
}

/** Source files of `sourceDirs`: code only, no declarations, no tests, nothing under an excluded name. */
export function environmentSourceFiles(
  rule: EnvConfig,
  ctx: RuleContext
): string[] {
  const skip = new Set(rule.excludeDirs);
  const result = new Set<string>();
  for (const dir of rule.sourceDirs) {
    if (!ctx.hasDirectory(dir))
      throw new Error(`El directorio ${dir} no existe en el repositorio`);
    for (const file of ctx.files) {
      if (!file.startsWith(`${dir}/`) || !ANALYZABLE.test(file)) continue;
      if (/\.d\.[cm]?ts$/.test(file) || /\.(?:spec|test)\./.test(file))
        continue;
      if (
        file
          .slice(dir.length + 1)
          .split("/")
          .some(segment => skip.has(segment))
      )
        continue;
      result.add(file);
    }
  }
  return [...result].sort();
}
