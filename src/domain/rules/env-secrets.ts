// 004: RF-15.H1, RF-15.E1, RF-15.F1 (example values that look like real secrets), RF-15.S1 (the value is never printed), INV-6.
import type { EnvSecretsRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

import type { RuleContext } from "./context.js";
import { exampleValues } from "./env/example.js";
import { splitList, type ManifestEntry } from "./env/manifest.js";
import { loadManifest } from "./env/shared.js";
import { buildFinding } from "./finding.js";

export async function evaluateEnvSecrets(
  rule: EnvSecretsRule,
  ctx: RuleContext
): Promise<Finding[]> {
  const { entries } = await loadManifest(rule, ctx);
  const secretEntries = new Map<string, ManifestEntry[]>();
  for (const entry of entries.filter(e => e.secret)) {
    const aliases = rule.environments.flatMap(e =>
      e.aliasesColumn ? splitList(entry.row[e.aliasesColumn]) : []
    );
    for (const alias of [entry.name, ...aliases])
      secretEntries.set(alias, [...(secretEntries.get(alias) ?? []), entry]);
  }
  const findings: Finding[] = [];
  for (const env of rule.environments) {
    if (!env.example) continue;
    for (const [name, { value, line }] of exampleValues(
      await ctx.readFile(env.example)
    )) {
      if (
        !value ||
        rule.placeholderPrefixes.some(prefix => value.startsWith(prefix))
      )
        continue;
      const secrets = secretEntries.get(name);
      const known = secrets?.some(entry => entry.placeholders.includes(value));
      const suspicious =
        rule.detectSecretLikeValues &&
        value.length >= 32 &&
        /^[A-Za-z0-9_\-+/=.]+$/.test(value) &&
        /[0-9]/.test(value) &&
        /[A-Za-z]/.test(value);
      if (!known && (secrets?.length || suspicious)) {
        findings.push(
          buildFinding(rule, {
            file: env.example,
            line,
            message: `El valor de ejemplo de ${name} puede ser un secreto real; usa un marcador`,
            hint: `Sustituye el valor de ${name} en ${env.example} por un marcador.`,
          })
        );
      }
    }
  }
  return findings;
}
