// 004: RF-1.H1, RF-1.E1 (packages), RF-2.H1, RF-2.E1 (undeclared internal imports), RF-3.H1 (package name), RF-4.H1 (excluded folders), RF-5.H1, RF-5.E1 (internal by name or prefix), RF-6.H1, RF-6.E1, RF-6.F1 (errors).
import type { WorkspaceDepsRule } from "../entities/CheckConfig.js";
import type { Finding } from "../entities/Finding.js";

import { ANALYZABLE } from "./analyzable.js";
import type { RuleContext } from "./context.js";
import { buildFinding } from "./finding.js";

const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;

interface WorkspacePackage {
  dir: string;
  name: string;
  declared: Set<string>;
}

const packageName = (specifier: string): string => {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
};

export async function evaluateWorkspaceDeps(
  rule: WorkspaceDepsRule,
  ctx: RuleContext
): Promise<Finding[]> {
  const dirs = new Set<string>();
  for (const group of rule.packageGroups) {
    if (!ctx.hasDirectory(group))
      throw new Error(
        `El grupo de paquetes ${group} no existe en el repositorio`
      );
    for (const file of ctx.files) {
      const match = file.match(/^(.+)\/([^/]+)\/package\.json$/);
      if (match && match[1] === group) dirs.add(`${group}/${match[2]}`);
    }
  }
  if (dirs.size === 0)
    throw new Error(
      "No se encontraron paquetes del workspace en los grupos configurados"
    );

  const packages: WorkspacePackage[] = [];
  for (const dir of [...dirs].sort()) {
    const file = `${dir}/package.json`;
    const text = await ctx.readFile(file);
    let manifest: Record<string, unknown> | undefined;
    try {
      manifest = JSON.parse(text) as Record<string, unknown>;
    } catch {
      manifest = undefined;
    }
    if (
      !manifest ||
      typeof manifest.name !== "string" ||
      manifest.name === ""
    ) {
      // RF-2.F1: paths in messages start at the root.
      throw new Error(
        `El package.json ${ctx.show?.(file) ?? file} no es JSON válido o no tiene "name" de texto`
      );
    }
    const declared = new Set<string>();
    for (const field of DEPENDENCY_FIELDS) {
      const entries = manifest[field];
      if (entries && typeof entries === "object")
        for (const name of Object.keys(entries)) declared.add(name);
    }
    packages.push({ dir, name: manifest.name, declared });
  }

  const names = new Set(packages.map(p => p.name));
  const skip = new Set(rule.excludeDirs);
  const findings: Finding[] = [];
  for (const pkg of packages) {
    const missing = new Set<string>();
    const candidates: string[] = [];
    for (const sourceDir of rule.sourceDirs) {
      const base = `${pkg.dir}/${sourceDir}`;
      if (!ctx.hasDirectory(base)) continue;
      for (const file of ctx.files) {
        if (
          !file.startsWith(`${base}/`) ||
          !ANALYZABLE.test(file) ||
          /\.d\.[cm]?ts$/.test(file)
        )
          continue;
        if (
          file
            .slice(base.length + 1)
            .split("/")
            .some(segment => skip.has(segment))
        )
          continue;
        candidates.push(file);
      }
    }
    for (const file of [...new Set(candidates)].sort()) {
      const analysis = await ctx.analyze(file);
      if (analysis.error !== undefined) continue;
      for (const imported of analysis.facts.imports) {
        if (imported.specifier.startsWith(".")) continue;
        const name = packageName(imported.specifier);
        const internal =
          names.has(name) ||
          rule.internalPrefixes.some(prefix =>
            imported.specifier.startsWith(prefix)
          );
        if (
          !internal ||
          name === pkg.name ||
          pkg.declared.has(name) ||
          missing.has(name)
        )
          continue;
        missing.add(name);
        findings.push(
          buildFinding(rule, {
            file,
            line: imported.line,
            // RF-2.F1: the package.json is named from the root.
            message: `La dependencia del workspace ${name} se importa pero no está declarada en ${ctx.show?.(`${pkg.dir}/package.json`) ?? `${pkg.dir}/package.json`}`,
            hint: `Añade ${name} a las dependencias de ${ctx.show?.(`${pkg.dir}/package.json`) ?? `${pkg.dir}/package.json`}.`,
          })
        );
      }
    }
  }
  return findings;
}
