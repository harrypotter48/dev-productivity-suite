// 002: RF-4.H1, RF-4.E1 (missing entries), RF-5.H1, RF-5.E1, RF-5.F1 (entry forms), RF-6.H1, RF-6.E1 (evaluable folders).
import type { FolderStructureRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";
import type { PathMatcher } from "../ports/PathMatcher.js";

import { buildFinding } from "./finding.js";

export function evaluateFolderStructure(
  rule: FolderStructureRule,
  files: readonly string[],
  matcher: PathMatcher,
  show: (file: string) => string = file => file
): Finding[] {
  const fileSet = new Set(files);
  // A folder is evaluable only when it holds at least one listed file at any depth.
  const folders = new Set<string>();
  for (const file of files) {
    const parts = file.split("/");
    for (let i = 1; i < parts.length; i++)
      folders.add(parts.slice(0, i).join("/"));
  }
  const matches = matcher.compile(rule.folders);
  const excluded = matcher.compile(rule.exclude);
  const hint = `Entradas obligatorias: ${rule.require.join(", ")}`;
  const findings: Finding[] = [];
  for (const folder of [...folders].sort()) {
    if (!matches(folder) || excluded(folder)) continue;
    // RF-5.H1, RF-5.F1: a trailing slash means a subfolder with files; otherwise an exact file.
    for (const entry of rule.require) {
      const present = entry.endsWith("/")
        ? folders.has(`${folder}/${entry.slice(0, -1)}`)
        : fileSet.has(`${folder}/${entry}`);
      if (!present)
        findings.push(
          buildFinding(
            rule,
            {
              file: folder,
              line: 1,
              message: `A la carpeta ${show(folder)} le falta ${entry}.`,
              hint,
            },
            { fileLevel: true }
          )
        );
    }
  }
  return findings;
}
