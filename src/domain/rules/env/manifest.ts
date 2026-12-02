// 004: RF-9.H1, RF-9.E1, RF-9.F1 (manifest rows), RF-9.S1 (no row value is ever echoed), INV-6.
import type { EnvConfig } from "../../entities/CheckConfig.js";

export const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;

export interface ManifestEntry {
  name: string;
  required: string;
  phase: string;
  secret: boolean;
  placeholders: string[];
  service?: string;
  row: Record<string, string>;
  line: number;
}

export interface ManifestProblem {
  line: number;
  message: string;
}

export function splitList(
  value: string | undefined,
  delimiter = ","
): string[] {
  return !value || value === "-"
    ? []
    : value
        .split(delimiter)
        .map(s => s.trim())
        .filter(Boolean);
}

type ManifestConfig = Pick<
  EnvConfig,
  "columns" | "delimiter" | "applicationValues" | "environments"
>;

export function parseManifest(
  text: string,
  config: ManifestConfig
): { entries: ManifestEntry[]; problems: ManifestProblem[] } {
  const entries: ManifestEntry[] = [];
  const problems: ManifestProblem[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const values = line.split(config.delimiter).map(s => s.trim());
    const problem = (message: string) =>
      problems.push({ line: index + 1, message });
    if (values.length !== config.columns.length)
      return problem(
        `La fila del manifiesto debe tener ${config.columns.length} columnas`
      );
    const row = Object.fromEntries(
      config.columns.map((column, i) => [column, values[i]])
    );
    if (!ENV_NAME.test(row.name))
      return problem(
        "La fila del manifiesto tiene un nombre de variable inválido"
      );
    if (seen.has(row.name))
      return problem(`Variable duplicada en el manifiesto: ${row.name}`);
    seen.add(row.name);
    // INV-6: the service value can reach messages, so it must be a plain identifier (or "-").
    if (row.service !== "-" && !/^[a-z][a-z0-9_-]*$/.test(row.service))
      return problem(`Servicio inválido para ${row.name}`);
    if (
      !["all", "-", ...config.environments.map(e => e.name)].includes(
        row.required
      )
    )
      return problem(`Requisito inválido para ${row.name}`);
    if (!["runtime", "build", "both"].includes(row.phase))
      return problem(`Fase inválida para ${row.name}`);
    if (!["yes", "no"].includes(row.secret))
      return problem(`Marca de secreto inválida para ${row.name}`);
    if (
      config.applicationValues &&
      !config.applicationValues.includes(row.application)
    )
      return problem(`Aplicación inválida para ${row.name}`);
    for (const env of config.environments) {
      if (
        env.aliasesColumn &&
        splitList(row[env.aliasesColumn]).some(name => !ENV_NAME.test(name))
      ) {
        return problem(`Alias de entorno inválido para ${row.name}`);
      }
    }
    entries.push({
      name: row.name,
      required: row.required,
      phase: row.phase,
      secret: row.secret === "yes",
      service: row.service === "-" ? undefined : row.service,
      placeholders: splitList(row.placeholders, ";"),
      row,
      line: index + 1,
    });
  });
  return { entries, problems };
}
