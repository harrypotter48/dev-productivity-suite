// 004: RF-12.H2, RF-12.E1, RF-12.E2, RF-12.F1 (delivery to Compose), RF-13.H1, RF-13.E1, RF-13.F1 (example), RF-14.H1, RF-14.E1 (service mapping).
import type { EnvDeliveryRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

import type { RuleContext } from "./context.js";
import { exampleValues } from "./env/example.js";
import { splitList } from "./env/manifest.js";
import { loadManifest } from "./env/shared.js";
import { buildFinding } from "./finding.js";

export async function evaluateEnvDelivery(
  rule: EnvDeliveryRule,
  ctx: RuleContext
): Promise<Finding[]> {
  const { entries } = await loadManifest(rule, ctx);
  const findings: Finding[] = [];
  for (const env of rule.environments) {
    const services = await ctx.compose(env.compose);
    const example = env.example
      ? exampleValues(await ctx.readFile(env.example))
      : undefined;
    for (const entry of entries) {
      const required = entry.required === "all" || entry.required === env.name;
      if (required && entry.phase !== "build" && entry.service) {
        const serviceName = env.services[entry.service];
        if (!serviceName)
          throw new Error(
            `No hay mapeo del servicio ${entry.service} para el entorno ${env.name}`
          );
        const service = services[serviceName];
        if (
          !service ||
          (!service.envKeys.includes(entry.name) &&
            !(env.allowEnvFile && service.hasEnvFile))
        ) {
          findings.push(
            buildFinding(
              rule,
              {
                file: env.compose,
                line: 1,
                message: `${entry.name} es obligatoria en ${env.name} pero no llega al servicio ${serviceName}`,
                hint: `Añade ${entry.name} al environment del servicio ${serviceName} en ${env.compose}.`,
              },
              { fileLevel: true }
            )
          );
        }
      }
      const aliases = env.aliasesColumn
        ? splitList(entry.row[env.aliasesColumn])
        : [entry.name];
      if (
        example &&
        env.example &&
        required &&
        entry.phase !== "build" &&
        aliases.length > 0 &&
        !aliases.some(alias => example.has(alias))
      ) {
        findings.push(
          buildFinding(
            rule,
            {
              file: env.example,
              line: 1,
              message: `${entry.name} es obligatoria en ${env.name} pero no está documentada en el ejemplo`,
              hint: `Documenta ${aliases.join(" o ")} en ${env.example}.`,
            },
            { fileLevel: true }
          )
        );
      }
    }
  }
  return findings;
}
