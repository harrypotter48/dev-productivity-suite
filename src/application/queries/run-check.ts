// 001: RF-14.H1 (stable order), RF-10.H1 and RF-11.H1 (exit from blockers), INV-2 (deterministic).
// 002: RF-15.H1 (dispatch by type), RF-13.H1 (parse-error findings), D7 (message tie-break).
import path from "node:path";

import type {
  CheckConfig,
  ConfigScope,
} from "../../domain/entities/CheckConfig.js";
import {
  SEVERITIES,
  type CheckSummary,
  type Finding,
  type Notice,
} from "../../domain/entities/Finding.js";
import type { PathMatcher } from "../../domain/ports/PathMatcher.js";
import type { FileChange } from "../../domain/ports/RepositoryChanges.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import {
  createRuleContext,
  type RuleContext,
  type RuleContextPorts,
} from "../../domain/rules/context.js";
import { evaluateRule } from "../../domain/rules/index.js";
import { packageName } from "../../domain/rules/package-name.js";

import { applyAdoption } from "./adoption.js";
import { isChanged, isIntroduced } from "./introduced.js";

export interface CheckPorts extends RuleContextPorts {
  files: RepositoryFiles;
  matcher: PathMatcher;
}

export interface CheckResult {
  findings: Finding[];
  hasRules: boolean;
  summary: CheckSummary;
  exitCode: 0 | 1;
  /** 005: downgrades, ignores and ready-to-raise rules; never counted and never change the exit. */
  notices: Notice[];
  /** 005: only with --base. */
  introducedSummary?: { introduced: CheckSummary; preexisting: CheckSummary };
}

export interface RunOptions {
  /** Today as YYYY-MM-DD; injectable so `until` can be tested (D6). */
  today?: string;
  /** Files changed since the base, with their added lines (--changed and --base). */
  changes?: ReadonlyMap<string, FileChange>;
  /** --base: mark every finding as introduced or pre-existing and block only on introduced blockers. */
  introduce?: boolean;
  /** --changed: report only the findings of changed files. */
  onlyChanged?: boolean;
  /** 006: --package, a directory of the repository; only the scopes that rule there are evaluated and only its findings are reported. */
  packageDir?: string;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const zeros = (): CheckSummary =>
  Object.fromEntries(SEVERITIES.map(s => [s, 0])) as CheckSummary;

function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A single config at the root: the scope every previous change used. */
export async function runCheck(
  ports: CheckPorts,
  config: CheckConfig,
  root: string,
  options: RunOptions = {}
): Promise<CheckResult> {
  return runChecks(
    ports,
    [
      {
        dir: "",
        rules: config.rules.map(rule => ({
          rule,
          layer: "raíz",
          shadowedDirs: [],
        })),
      },
    ],
    root,
    options
  );
}

const related = (scopeDir: string, packageDir: string): boolean =>
  scopeDir === "" ||
  packageDir === scopeDir ||
  packageDir.startsWith(`${scopeDir}/`) ||
  scopeDir.startsWith(`${packageDir}/`);

// 006: RF-6.F1, RF-6.S1 — `--package` is a directory inside the repository that has files.
function normalizePackageDir(value: string, files: readonly string[]): string {
  const dir = value.replace(/\/+$/, "");
  if (
    dir === "" ||
    dir.startsWith("/") ||
    /^[A-Za-z]:/.test(dir) ||
    dir.split("/").some(part => part === ".." || part === ".")
  ) {
    throw new Error(
      `--package ${JSON.stringify(value)} debe ser un directorio dentro del repositorio`
    );
  }
  if (!files.some(file => file.startsWith(`${dir}/`))) {
    throw new Error(
      `--package: el directorio ${dir} no existe en el repositorio`
    );
  }
  return dir;
}

export async function runChecks(
  ports: CheckPorts,
  scopes: readonly ConfigScope[],
  root: string,
  options: RunOptions = {}
): Promise<CheckResult> {
  const all = await ports.files.list(root);
  const packageDir =
    options.packageDir === undefined
      ? undefined
      : normalizePackageDir(options.packageDir, all);
  const today = options.today ?? localToday();
  const findings: Finding[] = [];
  const notices: Notice[] = [];
  const noticeKeys = new Set<string>();
  const failureKeys = new Set<string>();
  let hasRules = false;

  const every: ReadonlySet<string> = new Set(all);
  for (const scope of scopes) {
    if (packageDir !== undefined && !related(scope.dir, packageDir)) continue;
    const dir = scope.dir;
    const prefix = (file: string): string =>
      dir === "" ? file : `${dir}/${file}`;
    // RF-2.H1: a config evaluates only the files of its directory, with paths relative to it.
    const scopeFiles =
      dir === ""
        ? [...all]
        : all
            .filter(f => f.startsWith(`${dir}/`))
            .map(f => f.slice(dir.length + 1));
    const base = ports.reader;
    const aliases = ports.resolver;
    const scoped: RuleContextPorts =
      dir === ""
        ? ports
        : {
            ...ports,
            reader: base && {
              read: (r: string, f: string) => base.read(r, prefix(f)),
            },
            // 014: RF-9.F1: a tsconfig is found and extended as in the whole repository; the answer is
            // given back relative to the scope, like the paths of its rules.
            resolver: aliases && {
              resolve: async (r: string, from: string, to: string) => {
                const found = await aliases.resolve(r, prefix(from), to, every);
                if (found.kind !== "path") return found;
                const inside = path.posix.relative(dir, found.path);
                // An alias that leads out of the scope counts as the package it was written as, so a
                // rule that forbids that package still sees it, subpaths included.
                return inside.startsWith("../") && !to.startsWith(".")
                  ? { kind: "package" as const, name: packageName(to) }
                  : { ...found, path: inside };
              },
            },
            displayPath: prefix,
            scopeDir: dir,
          };
    const ctx = createRuleContext(scoped, root, scopeFiles);
    for (const effective of scope.rules) {
      hasRules = true;
      // RF-4.H1: a root rule does not evaluate the directories where another layer replaces it.
      let view: RuleContext = ctx;
      if (effective.shadowedDirs.length > 0) {
        const kept = scopeFiles.filter(
          f =>
            !effective.shadowedDirs.some(d => f === d || f.startsWith(`${d}/`))
        );
        view = {
          ...ctx,
          files: kept,
          fileSet: new Set(kept),
          hasDirectory: d => kept.some(f => f.startsWith(`${d}/`)),
        };
      }
      const own = effective.rule.off
        ? []
        : await evaluateRule(effective.rule, view);
      const adoption = applyAdoption(
        [effective.rule],
        own,
        ports.matcher,
        today
      );
      // RF-2: `ignore.files` is relative to the scope, so paths are prefixed after the adoption.
      for (const finding of adoption.visible) {
        finding.file = prefix(finding.file);
        findings.push(finding);
      }
      // RF-10.H1: a notice of an inherited rule says which layer it comes from.
      for (const n of adoption.notices) {
        // 008: RF-9.H1, RF-9.E1 — a downgrade notice names the layer that declared the downgrade.
        const origin = ["downgrade", "expired", "ready-to-raise"].includes(
          n.kind
        )
          ? (effective.severityLayer ?? effective.layer)
          : effective.layer;
        const labeled = origin === "raíz" ? n : { ...n, layer: origin };
        // A rule inherited and overridden is evaluated per scope: one notice per origin.
        const key = JSON.stringify(
          n.kind === "ignore" || n.kind === "ignore-unused"
            ? n
            : { ...n, count: undefined }
        );
        if (!noticeKeys.has(key)) {
          noticeKeys.add(key);
          notices.push(labeled);
        }
      }
    }
    for (const failure of ctx.parseErrorFindings()) {
      failure.file = prefix(failure.file);
      // One parse-error per file even when several scopes analyze it (RF-15.E1).
      const key = `${failure.file}|${failure.message}`;
      if (failureKeys.has(key)) continue;
      failureKeys.add(key);
      findings.push(failure);
    }
  }
  // A file that could not be analyzed may still break a rule, so an incomplete run never suggests raising one.
  const finalNotices = findings.some(f => f.rule === "parse-error")
    ? notices.filter(n => n.kind !== "ready-to-raise")
    : notices;
  const visible = findings;
  const shown: Finding[] = [];
  for (const finding of visible) {
    // 006: RF-6.H1 — with --package only the findings under that directory are reported.
    if (
      packageDir !== undefined &&
      finding.file !== packageDir &&
      !finding.file.startsWith(`${packageDir}/`)
    )
      continue;
    const changes = options.changes;
    if (changes && options.onlyChanged && !isChanged(finding, changes))
      continue;
    shown.push(
      changes && options.introduce
        ? { ...finding, introduced: isIntroduced(finding, changes) }
        : finding
    );
  }
  shown.sort(
    (a, b) =>
      compare(a.file, b.file) ||
      a.line - b.line ||
      compare(a.rule, b.rule) ||
      compare(a.message, b.message)
  );
  const summary = zeros();
  for (const finding of shown) summary[finding.severity] += 1;
  if (!options.introduce) {
    return {
      findings: shown,
      hasRules,
      summary,
      exitCode: summary.blocker > 0 ? 1 : 0,
      notices: finalNotices,
    };
  }
  // RF-15.H1: only an introduced blocker blocks; the pre-existing ones are reported and counted apart.
  const introduced = zeros();
  const preexisting = zeros();
  for (const finding of shown)
    (finding.introduced ? introduced : preexisting)[finding.severity] += 1;
  return {
    findings: shown,
    hasRules,
    summary,
    exitCode: introduced.blocker > 0 ? 1 : 0,
    notices: finalNotices,
    introducedSummary: { introduced, preexisting },
  };
}
