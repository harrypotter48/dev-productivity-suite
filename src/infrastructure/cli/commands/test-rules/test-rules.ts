// 006: RF-18.H1, RF-18.E1, RF-18.F1 (cases and exit codes), RF-18.S1 (only virtual files), INV-1, INV-3.
// 008: RF-8 (warning for off rules with cases).
import type { CheckPorts } from "../../../../application/queries/run-check.js";
import {
  offRulesWithCases,
  runRuleTests,
} from "../../../../application/queries/test-rules.js";
import type { ResolvedScopes } from "../../../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../../../domain/ports/RepositoryFiles.js";
import { escapeControl, type CheckIO } from "../check/check.js";

export interface TestRulesPorts {
  files: RepositoryFiles;
  resolveConfig: (
    root: string,
    cwd: string,
    configPath?: string
  ) => Promise<ResolvedScopes>;
  makeTestPorts: (files: Record<string, string>) => CheckPorts;
}

export async function executeTestRules(
  options: { format?: string; config?: string },
  cwd: string,
  ports: TestRulesPorts,
  io: CheckIO
): Promise<number> {
  const fail = (lines: string[]): number => {
    for (const text of lines) io.stderr(text + "\n");
    return 2;
  };
  const format = options.format ?? "text";
  if (!["text", "json"].includes(format))
    return fail([
      `Formato no válido: ${JSON.stringify(format)}. Valores válidos: text, json`,
    ]);
  try {
    const root = await ports.files.root(cwd);
    const resolved = await ports.resolveConfig(root, cwd, options.config);
    if (!resolved.scopes) return fail(resolved.errors);
    const outcomes = await runRuleTests(resolved.scopes, ports.makeTestPorts);
    const skipped = offRulesWithCases(resolved.scopes);
    const passed = outcomes.filter(o => o.ok).length;
    const failed = outcomes.length - passed;
    if (format === "json") {
      io.stdout(
        JSON.stringify(
          {
            cases: outcomes.map(({ rule, layer, name, ok, diff }) => ({
              rule,
              layer,
              name,
              ok,
              ...(diff === undefined ? {} : { diff }),
            })),
            summary: { passed, failed },
            // RF-8.H1 (json): notices only when there is a warning (RF-8.E1).
            ...(skipped.length === 0
              ? {}
              : {
                  notices: skipped.map(s => ({
                    kind: "off-with-cases",
                    ...s,
                  })),
                }),
          },
          null,
          2
        ) + "\n"
      );
    } else {
      const lines = outcomes.map(o =>
        o.ok
          ? `ok     ${o.rule} · ${o.name}`
          : `FALLA  ${o.rule} · ${o.name}: ${o.diff}`
      );
      for (const s of skipped)
        lines.push(
          `aviso: la regla ${s.rule} está apagada (off) y tiene ${s.cases} caso(s); no se ejecutaron`
        );
      lines.push("", `Casos: ${passed} correctos, ${failed} fallidos`);
      io.stdout(lines.map(escapeControl).join("\n") + "\n");
    }
    return failed > 0 ? 1 : 0;
  } catch (error) {
    return fail([error instanceof Error ? error.message : String(error)]);
  }
}
