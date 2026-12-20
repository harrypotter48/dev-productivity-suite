import { stripVTControlCharacters } from "node:util";

import type { RunTask, TaskRunner } from "../../domain/ports/TaskRunner.js";

const maxDiagnostics = 40;
const eslintDiagnostic = /^\d+:\d+\s+error\s/;
// Jest/Vitest, Node.js, pytest, Go, Cargo, tsc, ESLint and Vite/Rollup.
const runnerDiagnostics = [
  /^(?:FAIL\s|[●×✕✗]\s|❯\s[^()]+\([^)]*\bfailed\b|AssertionError\b|Cannot find (?:module|package)\b|Expected:|Received:)/,
  // 010: RF-3.H1. Keep named Node.js failures and skip the section heading.
  /^✖\s(?!failing tests:$)\S/,
  /^(?:FAILED\s|ERROR\s+at\s|E\s{2,}\S)/,
  /^(?:--- FAIL:|FAIL\s|panic:|go:\s|[^:]+\.go:\d+:\d+:)/,
  /^(?:test\s.*\s\.\.\. FAILED$|thread\s.*\bpanicked at\b|error\[E\d+\]:)/,
  /\berror TS\d+:/,
  /^ESLint (?:couldn't|could not|was unable to) find\b/,
  // 011: RF-3.F1. Keep the resolution error alongside the build failure banner.
  /^Could not (?:resolve|load)\b/,
];
const genericDiagnostic =
  /(?:^ERROR\b|\b(?:error|exception|assertionerror|fatal|panic):|\bfailed\b)/i;

const clean = (line: string): string => stripVTControlCharacters(line).trim();

// 010: RF-2.E1, RF-3.H1, RF-3.E1, RF-3.F1. El resumen no modifica el log.
async function summarize(lines: AsyncIterable<string>, failed: boolean) {
  const specific = new Set<string>();
  const generic = new Set<string>();
  let passed: number | undefined;
  let cargoPassed: number | undefined;
  let goPassed: number | undefined;
  let eslintFile: string | undefined;
  for await (const raw of lines) {
    const plain = stripVTControlCharacters(raw);
    const line = plain.trim();
    const cargo = /^test result: ok\. (\d+) passed;/.exec(line);
    const tests = /^Tests(?::|[ \t]{2,})/.test(line)
      ? /\b(\d+) passed\b/.exec(line)
      : null;
    const pytest =
      /^(?:=+\s+)?(?:\d+ \w+, )*(\d+) passed(?:,| in |\s*=|$)/.exec(line);
    if (cargo) cargoPassed = (cargoPassed ?? 0) + Number(cargo[1]);
    if (plain.startsWith("--- PASS: ")) goPassed = (goPassed ?? 0) + 1;
    const count = tests ?? pytest;
    if (count) passed = Number(count[1]);
    if (!failed) continue;
    if (plain === line && /^(?:\/|[A-Za-z]:[\\/])/.test(line))
      eslintFile = line;
    else if (line === "") eslintFile = undefined;
    if (specific.size < maxDiagnostics) {
      if (eslintDiagnostic.test(line))
        specific.add(eslintFile ? `${eslintFile}:${line}` : line);
      else if (runnerDiagnostics.some(pattern => pattern.test(line)))
        specific.add(line);
    }
    if (generic.size < maxDiagnostics && genericDiagnostic.test(line))
      generic.add(line);
  }
  return {
    passed: passed ?? cargoPassed ?? goPassed,
    diagnostics: [...(specific.size > 0 ? specific : generic)],
  };
}

// 010: RF-2.F1, INV-2. 011: RF-2.H1, RF-3.F1.
export async function runTask(
  runner: TaskRunner,
  task: RunTask,
  cwd: string,
  [command, ...args]: readonly [string, ...string[]]
): Promise<{ code: number; text: string }> {
  const result = await runner.execute(task, cwd, command, args);
  let code = result.code;
  let problem = result.error;
  let passed: number | undefined;
  let diagnostics: string[] = [];
  // 011: RF-2.H1, RF-3.F1. Other successful tasks need no log analysis.
  if (result.logPath && (task === "test" || code !== 0)) {
    try {
      ({ passed, diagnostics } = await summarize(
        runner.readLog(result.logPath),
        code !== 0
      ));
    } catch (error) {
      code ||= 1;
      problem = `No se pudo leer el log (${error instanceof Error ? error.message : String(error)})`;
    }
  }
  if (code === 0) {
    const count = passed === undefined ? "" : ` · ${passed} passed`;
    return {
      code,
      text: `ok ${task}${count} · ${result.durationSeconds.toFixed(1)}s\n`,
    };
  }
  const log = result.logPath ? ` · log: ${result.logPath}` : "";
  const lines = problem
    ? [clean(problem.split("\n")[0]), ...diagnostics]
    : diagnostics;
  return {
    code,
    text: [
      ...new Set(lines.slice(0, maxDiagnostics)),
      `exit ${code}${log}\n`,
    ].join("\n"),
  };
}
