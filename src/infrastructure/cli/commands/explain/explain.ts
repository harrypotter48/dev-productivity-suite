// 006: RF-16.H1, RF-16.E1 (explain a rule type), RF-16.F1 (unknown type is exit 2).
import {
  COMMON_KEYS,
  RULE_CATALOG,
  type RuleKeyDoc,
} from "../../../../domain/rules/catalog.js";
import type { CheckIO } from "../check/check.js";

const line = (doc: RuleKeyDoc): string =>
  `  ${doc.name} (${doc.required ? "obligatorio" : "opcional"}): ${doc.description}`;

export function executeExplain(type: string | undefined, io: CheckIO): number {
  const entry = RULE_CATALOG.find(candidate => candidate.type === type);
  if (!entry) {
    io.stderr(
      `Tipo de regla desconocido: ${JSON.stringify(type ?? "")}. Tipos válidos: ${RULE_CATALOG.map(e => e.type).join(", ")}\n`
    );
    return 2;
  }
  io.stdout(
    [
      `${entry.type}: ${entry.description}`,
      `Severidad por defecto: ${entry.defaultSeverity}`,
      "",
      "Claves del tipo:",
      ...entry.keys.map(line),
      "",
      "Claves comunes a todas las reglas:",
      ...COMMON_KEYS.map(line),
      "",
      "Ejemplo:",
      ...entry.example.split("\n").map(l => `  ${l}`),
    ].join("\n") + "\n"
  );
  return 0;
}
