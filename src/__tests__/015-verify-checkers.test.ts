// 015-comprobadores-en-devbooster: the three rigorkit checkers, run from DevBooster with the same verdicts.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const FROZEN = path.resolve("lib/commands/verify/check-frozen-tests.mjs");
const TRACE = path.resolve("lib/commands/verify/check-branch-trace.mjs");
const SCENARIOS = path.resolve("lib/commands/verify/check-scenarios.mjs");
const CONSTITUTION = "# Constitution\n## Test paths (frozen tests)\n- `src/**/*.test.js`\n";
const RED_TEST = "// RF-8.H1: expected behavior\n";

const temporary: string[] = [];
const scratch = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-015-")));
  temporary.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of temporary.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (root: string, ...args: string[]) =>
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
const put = (root: string, file: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};
const commit = (root: string, message: string) => {
  git(root, "add", "-A");
  git(root, "commit", "-qm", message);
  return git(root, "rev-parse", "HEAD");
};
const init = (root: string) => {
  git(root, "init", "-q");
  git(root, "config", "user.name", "Fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
};
/** A change with a confirmed base and one test(red). */
const fixture = (constitution = CONSTITUTION) => {
  const root = scratch();
  init(root);
  put(root, "specs/constitution.md", constitution);
  put(root, "README.md", "fixture");
  const base = commit(root, "fixture base");
  put(root, "src/form.test.js", RED_TEST);
  const red = commit(root, "test(red): HU-1 form behavior");
  return { root, base, red };
};

const run = (script: string, args: string[], cwd?: string) => {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: cwd ?? scratch(), encoding: "utf8" });
  return { status: result.status, output: result.stdout + result.stderr };
};
type Change = { root: string; base: string; red: string };
const frozen = (f: Change, { red = true, extra = [] as string[] } = {}) =>
  run(FROZEN, ["--root", f.root, "--base", f.base, ...(red ? ["--red", f.red] : []), ...extra], f.root);
const passes = (result: { status: number | null; output: string }, check = "frozen") => {
  expect(result.output).toContain(`${check}: PASS`);
  expect(result.status).toBe(0);
};
const fails = (result: { status: number | null; output: string }, message: RegExp) => {
  expect(result.output).toMatch(message);
  expect(result.status).toBe(1);
};

describe("015-comprobadores-en-devbooster frozen tests", () => {
  const amend = (cited: string, record?: string) => {
    const f = fixture();
    if (record) put(f.root, "specs/changes/001-x/spec.md", `# Spec 001\n\n${record}\n`);
    put(f.root, "src/form.test.js", "// amended\n");
    commit(f.root, `test(amend): HU-1 ${cited}`);
    return f;
  };
  const relaxed = "# Constitution\n## Test paths (frozen tests)\n- `other/**/*.test.js`\n";

  it("RF-1.H1: no test changed after the boundary passes", () => {
    const f = fixture();
    put(f.root, "src/module.js", "export const value = 1;\n");
    commit(f.root, "test(green): HU-1");
    passes(frozen(f));
  });

  it.each([
    ["AMEND-7-A", "- AMEND-7-A: corrected"],
    ["spec.md#RF-8", "- RF-8: form"],
    ["spec.md#questions-and-answers", "## Questions and answers"],
    ["spec.md#b1--form", "## B1 — Form"],
    ["spec.md#aclaración-final", "## Aclaración final"],
  ])("RF-1.H2: a test(amend) citing %s, written in the spec, passes and is counted", (cited, record) => {
    const result = frozen(amend(cited, record));
    passes(result);
    expect(result.output).toContain("1 cited amendment path(s)");
  });

  it("RF-1.H2: an amendment is found next to the constitution of a package", () => {
    const f = fixture();
    put(f.root, "pkg/specs/constitution.md", CONSTITUTION);
    const base = commit(f.root, "chore: package");
    put(f.root, "src/pkg.test.js", "// first\n");
    const red = commit(f.root, "test(red): HU-2 package");
    put(f.root, "pkg/specs/changes/001-x/spec.md", "- AMEND-5: corrected\n");
    put(f.root, "src/pkg.test.js", "// amended\n");
    commit(f.root, "test(amend): HU-2 AMEND-5");
    passes(frozen({ root: f.root, base, red }, { extra: ["--constitution", "pkg/specs/constitution.md"] }));
  });

  it("RF-1.E1: an edit that a later commit reverts still fails", () => {
    const f = fixture();
    put(f.root, "src/form.test.js", "// weakened\n");
    commit(f.root, "fix: weaken assertions");
    put(f.root, "src/form.test.js", RED_TEST);
    commit(f.root, "fix: restore assertions");
    fails(frozen(f), /form\.test\.js/);
  });

  it.each([
    ["AMEND-NADA", undefined],
    ["spec.md#RF-99", undefined],
    ["AMEND-1", "- AMEND-10: other"],
    ["spec.md#form", "The form."],
  ])("RF-1.F1: citing %s when it is not written fails and says so", (cited, record) => {
    fails(frozen(amend(cited, record)), /not found under specs/);
  });

  it("RF-1.F2: a test(amend) that only names an RF fails", () => {
    fails(frozen(amend("RF-8 make green", "- RF-8: form")), /without a cited test\(amend\)/);
  });

  it("RF-1.S1: relaxing the constitution after the boundary hides nothing", () => {
    const f = fixture();
    put(f.root, "specs/constitution.md", relaxed);
    put(f.root, "src/form.test.js", "// weakened\n");
    commit(f.root, "fix: change patterns and test");
    fails(frozen(f), /form\.test\.js/);
  });

  it("RF-2.H1: the approved commit with no later change passes", () => {
    passes(frozen(fixture()));
  });

  it("RF-2.E1: with the approved commit, a later test(red) that only adds still fails", () => {
    const f = fixture();
    put(f.root, "src/next.test.js", "// next\n");
    commit(f.root, "test(red): HU-1 next block");
    fails(frozen(f), /next\.test\.js/);
  });

  it("RF-2.F1: a commit that is not a test(red) of the change is refused", () => {
    const f = fixture();
    put(f.root, "src/module.js", "export const value = 1;\n");
    const green = commit(f.root, "test(green): HU-1");
    fails(frozen({ ...f, red: green }), /not a test\(red\)/);
  });

  it.each(["-not-a-revision", "HEAD\nHEAD"])("RF-2.S1: %j is rejected without reaching Git", value => {
    const f = fixture();
    fails(frozen({ ...f, red: value }), /confirmed Git revision/);
  });

  it("RF-3.H1: without the approved commit, a later test(red) may add tests", () => {
    const f = fixture();
    put(f.root, "src/form.test.js", `${RED_TEST}// RF-9.H1: next block\n`);
    put(f.root, "src/next.test.js", "// RF-9.E1\n");
    commit(f.root, "test(red): HU-1 next block");
    passes(frozen(f, { red: false }));
  });

  it("RF-3.E1: whitespace at the end of a line is not a change", () => {
    const f = fixture();
    put(f.root, "src/form.test.js", "// RF-8.H1: expected behavior   \n");
    commit(f.root, "test(red): HU-1 spaces");
    passes(frozen(f, { red: false }));
  });

  it("RF-3.F1: a later test(red) cannot replace or delete lines", () => {
    const f = fixture();
    put(f.root, "src/form.test.js", "// weaker\n");
    commit(f.root, "test(red): HU-1 form behavior again");
    fails(frozen(f, { red: false }), /form\.test\.js/);
    fs.rmSync(path.join(f.root, "src/form.test.js"));
    commit(f.root, "test(red): HU-1 drop it");
    fails(frozen(f, { red: false }), /form\.test\.js/);
  });

  it("RF-3.F2: no test(red) from the base fails", () => {
    const f = fixture();
    fails(frozen({ ...f, base: f.red }, { red: false }), /No frozen test\(red\)/);
  });

  it("RF-3.S1: a base that is not an ancestor fails", () => {
    const f = fixture();
    git(f.root, "switch", "-qc", "other", f.base);
    put(f.root, "other.md", "other");
    const other = commit(f.root, "chore: other");
    git(f.root, "switch", "-q", "-");
    const result = frozen({ ...f, base: other });
    fails(result, /merge-base --is-ancestor/);
    expect(result.output).toContain("frozen: FAIL");
  });

  it("RF-4.H1: uncommitted changes outside the test paths pass", () => {
    const f = fixture();
    put(f.root, "src/module.js", "export const value = 1;\n");
    passes(frozen(f));
  });

  it("RF-4.E1: an untracked test fails", () => {
    const f = fixture();
    put(f.root, "src/new.test.js", "// new\n");
    fails(frozen(f), /new\.test\.js/);
  });

  it("RF-4.F1: a staged edit cannot hide behind a restored file", () => {
    const f = fixture();
    put(f.root, "src/form.test.js", "// changed\n");
    git(f.root, "add", "src/form.test.js");
    put(f.root, "src/form.test.js", RED_TEST);
    fails(frozen(f), /form\.test\.js/);
  });
});

describe("015-comprobadores-en-devbooster branch trace", () => {
  const patch = (body: string) => {
    const dir = scratch();
    put(dir, "review.patch", `diff --git a/src/form.js b/src/form.js\n--- a/src/form.js\n+++ b/src/form.js\n@@ -1,1 +1,2 @@\n${body}\n`);
    return run(TRACE, ["--diff", path.join(dir, "review.patch")], dir);
  };
  const repository = (f: Change) => run(TRACE, ["--root", f.root, "--base", f.base], f.root);

  it("RF-5.H1: a citation on a context line of the block covers the branch", () => {
    passes(patch(" // RF-2.H1\n+if (visible) show();"), "trace");
    passes(patch("+// INV-1\n+return option ?? fallback;"), "trace");
  });

  it("RF-5.E1: branch words inside strings and comments do not count", () => {
    passes(patch('+const text = "if (x) a || b";\n+const name = obj?.name;\n+const t = `if (x) a || b`;'), "trace");
  });

  it("RF-5.E2: for, while and else are not branches", () => {
    passes(patch("+for (const item of list) run(item);\n+while (busy()) wait();\n+} else {"), "trace");
  });

  it("RF-5.E3: an untracked file with an uncited branch fails", () => {
    const f = fixture();
    put(f.root, "src/new.js", "if (visible) show();\n");
    fails(repository(f), /src\/new\.js:1/);
  });

  it("RF-5.F1: a staged branch cannot hide behind a restored file", () => {
    const f = fixture();
    put(f.root, "src/module.js", "export const value = 1;\n");
    const base = commit(f.root, "fixture source");
    put(f.root, "src/module.js", "if (visible) show();\n");
    git(f.root, "add", "src/module.js");
    put(f.root, "src/module.js", "export const value = 1;\n");
    fails(repository({ ...f, base }), /src\/module\.js:1/);
  });

  it("RF-5.S1: an untracked link that leaves the repository fails without showing it", () => {
    const f = fixture();
    const outside = scratch();
    put(outside, "private.js", "if (privateValue) run();\n");
    fs.symlinkSync(path.join(outside, "private.js"), path.join(f.root, "src/leak.js"));
    const result = repository(f);
    fails(result, /must stay inside repository/);
    expect(result.output).not.toContain("privateValue");
  });
});

describe("015-comprobadores-en-devbooster scenarios", () => {
  const rows = (...lines: string[]) => lines.join("\n");
  const COMPLETE = rows(
    "| RF-1.H1 | happy | a | b | c |",
    "| RF-1.E1 | edge | a | b | c |",
    "| RF-1.F | n/a — no failure | | | |",
    "| RF-1.S | n/a — no users | | | |"
  );
  const spec = (table = COMPLETE, heading = "## Test scenarios") => `# Spec\n\n- RF-1: the system\n\n${heading}\n${table}\n`;
  const covered = (change = "001-a") => `describe("${change}", () => { "RF-1.H1"; "RF-1.E1"; });\n`;
  const project = ({ text = spec(), test = covered(), repository = true } = {}) => {
    const root = scratch();
    if (repository) init(root);
    put(root, "specs/changes/001-a/spec.md", text);
    put(root, "src/a.test.js", test);
    return root;
  };
  const named = (root: string) => run(SCENARIOS, ["specs/changes/001-a/spec.md"], root);
  const all = (cwd: string, ...args: string[]) => run(SCENARIOS, args, cwd);

  it("RF-6.H1: the four types, or a justified n/a, pass", () => {
    const result = named(project());
    expect(result.output).toContain("✓ 001-a");
    expect(result.status).toBe(0);
  });

  it("RF-6.E1: the Spanish heading is recognized", () => {
    const result = named(project({ text: spec(COMPLETE, "## Escenarios de prueba") }));
    expect(result.output).toContain("✓ 001-a");
    expect(result.status).toBe(0);
  });

  it("RF-6.F1: a repeated ID, or one of a missing RF, is named", () => {
    fails(named(project({ text: spec(rows(COMPLETE, "| RF-1.H1 | happy | a | b | c |")) })), /RF-1\.H1: duplicate ID/);
    fails(named(project({ text: spec(rows(COMPLETE, "| RF-7.H1 | happy | a | b | c |")) })), /RF-7 does not exist/);
  });

  it("RF-6.F2: no scenarios section, or no RF, fails", () => {
    fails(named(project({ text: "# Spec\n\n- RF-1: the system\n" })), /missing section/);
    fails(named(project({ text: "# Spec\n\n## Test scenarios\n" })), /no RF found/);
  });

  it("RF-6.F3: n/a without a reason, or beside scenarios, fails", () => {
    const bare = COMPLETE.replace("n/a — no users", "n/a");
    fails(named(project({ text: spec(bare) })), /n\/a row has no reason/);
    const both = rows(COMPLETE, "| RF-1.S1 | security | a | b | c |");
    fails(named(project({ text: spec(both) })), /both scenarios and n\/a/);
  });

  it("RF-7.H1: a named spec with every scenario tested passes", () => {
    const result = named(project());
    expect(result.output).toContain("4 scenarios");
    expect(result.status).toBe(0);
  });

  it("RF-7.E1: checking all, a change with no test at all only warns", () => {
    const result = all(project({ test: "// nothing yet\n" }));
    expect(result.output).toContain("no scenario has a test yet");
    expect(result.status).toBe(0);
  });

  it("RF-7.E2: checking all, a change with part of its tests fails", () => {
    fails(all(project({ test: 'describe("001-a", () => { "RF-1.H1"; });\n' })), /RF-1\.E1: missing test/);
  });

  it("RF-7.F1: a test of another change does not count", () => {
    fails(named(project({ test: covered("002-b") })), /RF-1\.H1: missing test/);
  });

  it("RF-9.H1: several specs and test folders are accepted", () => {
    const root = project({ test: 'describe("001-a", () => { "RF-1.H1"; });\n' });
    put(root, "other/b.test.js", 'describe("001-a", () => { "RF-1.E1"; });\n');
    put(root, "specs/changes/002-b/spec.md", spec(COMPLETE));
    put(root, "other/c.test.js", covered("002-b"));
    const result = all(root, "specs/changes/001-a/spec.md", "specs/changes/002-b/spec.md", "--tests", "src", "--tests", "other");
    expect(result.output).toContain("✓ 001-a");
    expect(result.output).toContain("✓ 002-b");
    expect(result.status).toBe(0);
  });

  it("RF-10.H1: from a subfolder, specs and tests are found from the repository root", () => {
    const result = all(path.join(project(), "src"));
    expect(result.output).toContain("✓ 001-a — 4 scenarios");
    expect(result.status).toBe(0);
  });

  it("RF-10.E1: a project with no active change has nothing to check", () => {
    const root = scratch();
    init(root);
    const result = all(root);
    expect(result.output).toContain("nothing to check");
    expect(result.status).toBe(0);
  });

  it("RF-10.E2: outside a Git repository the current folder is searched", () => {
    const result = all(project({ repository: false }));
    expect(result.output).toContain("✓ 001-a — 4 scenarios");
    expect(result.status).toBe(0);
  });

  it("RF-10.F1: from a subfolder, a missing test still fails", () => {
    const root = project({ test: 'describe("001-a", () => { "RF-1.H1"; });\n' });
    fails(all(path.join(root, "src")), /RF-1\.E1: missing test/);
  });
});

describe("015-comprobadores-en-devbooster arguments", () => {
  it.each([
    [FROZEN, "devbooster verify tests"],
    [TRACE, "devbooster verify trace"],
    [SCENARIOS, "devbooster verify scenarios"],
  ])("RF-8.H1: --help shows how to use %s and checks nothing", (script, usage) => {
    const result = run(script, ["--help"]);
    expect(result.output).toContain(`Usage: ${usage}`);
    expect(result.status).toBe(0);
  });

  it.each([FROZEN, TRACE])("RF-8.E1: a repeated argument fails (%s)", script => {
    fails(run(script, ["--base", "HEAD", "--base", "HEAD"]), /Invalid or duplicate/);
  });

  it.each([FROZEN, TRACE])("RF-8.F1: outside a Git repository it fails with the reason (%s)", script => {
    fails(run(script, ["--base", "HEAD"]), /not a git repository/i);
  });

  it("RF-8.F2: a constitution with no test paths, or an unsupported one, fails", () => {
    fails(frozen(fixture("# Constitution\n")), /does not declare Test paths/);
    fails(frozen(fixture("# Constitution\n## Test paths (frozen tests)\n- `src/{a,b}/*.js`\n")), /Unsupported test glob/);
  });

  it("RF-8.S1: a constitution outside the repository, or a link, is rejected", () => {
    const f = fixture();
    const outside = scratch();
    put(outside, "constitution.md", CONSTITUTION);
    fails(frozen(f, { extra: ["--constitution", path.join(outside, "constitution.md")] }), /non-symlink path inside/);
    fs.symlinkSync("constitution.md", path.join(f.root, "specs/linked.md"));
    fails(frozen(f, { extra: ["--constitution", "specs/linked.md"] }), /non-symlink path inside/);
  });

  it("RF-9.E1: a diff file is evaluated outside a repository", () => {
    const dir = scratch();
    put(dir, "a.patch", "diff --git a/src/a.js b/src/a.js\n--- a/src/a.js\n+++ b/src/a.js\n@@ -0,0 +1,2 @@\n+// INV-1\n+if (ok) run();\n");
    passes(run(TRACE, ["--diff", "a.patch"], dir), "trace");
  });

  it("RF-9.F1: a base and a diff file together fail", () => {
    fails(run(TRACE, ["--base", "HEAD", "--diff", "a.patch"]), /Choose --diff or --base/);
  });

  it("RF-8.E1: a scenarios option without its value fails instead of searching nowhere", () => {
    const root = scratch();
    put(root, "specs/changes/001-a/spec.md", "- RF-1: x\n\n## Test scenarios\n| RF-1.H1 | happy | a | b | c |\n| RF-1.E | n/a — none |\n| RF-1.F | n/a — none |\n| RF-1.S | n/a — none |\n");
    fails(run(SCENARIOS, ["--tests"], root), /--tests needs a folder/);
  });
});

describe("015-comprobadores-en-devbooster nothing passes unchecked", () => {
  const patch = (text: string) => {
    const dir = scratch();
    put(dir, "review.patch", text);
    return run(TRACE, ["--diff", path.join(dir, "review.patch")], dir);
  };
  const hunk = (body: string) => `diff --git a/src/form.js b/src/form.js\n--- a/src/form.js\n+++ b/src/form.js\n@@ -1,1 +1,2 @@\n${body}\n`;
  const repository = (f: Change) => run(TRACE, ["--root", f.root, "--base", f.base], f.root);
  const uncited = () => {
    const f = fixture();
    put(f.root, "src/module.js", "export const value = 1;\n");
    const base = commit(f.root, "fixture source");
    put(f.root, "src/module.js", "if (visible) show();\n");
    return { ...f, base };
  };
  const SCENARIO_SPEC = "- RF-1: x\n\n## Test scenarios\n| RF-1.H1 | happy | a | b | c |\n| RF-1.E | n/a — none |\n| RF-1.F | n/a — none |\n| RF-1.S | n/a — none |\n";
  const change = (test?: string, text = SCENARIO_SPEC) => {
    const root = scratch();
    init(root);
    put(root, "specs/changes/001-a/spec.md", text);
    if (test) put(root, "tests/a.test.js", test);
    return root;
  };
  const tested = 'describe("001-a", () => { "RF-1.H1"; });\n';

  it("RF-4.F2: an uncommitted rename of a test fails and names it", () => {
    const f = fixture();
    git(f.root, "mv", "src/form.test.js", "src/form.js");
    fails(frozen(f), /form\.test\.js: uncommitted/);
  });

  it.each([
    ["color.ui", "always"],
    ["color.diff", "always"],
    ["diff.noprefix", "true"],
    ["diff.interHunkContext", "50"],
  ])("RF-5.E4: the Git setting %s does not hide a branch", (key, value) => {
    const f = uncited();
    git(f.root, "config", key, value);
    fails(repository(f), /src\/module\.js:1: branch/);
  });

  it("RF-5.E4: a file marked as having no diff is still read", () => {
    const f = uncited();
    put(f.root, ".gitattributes", "*.js -diff\n");
    fails(repository(f), /src\/module\.js:1: branch/);
  });

  it("RF-8.F3: a file that is not a diff fails", () => {
    fails(patch("hola\n"), /not a diff/);
  });

  it("RF-8.F4: a test folder that does not exist fails and is named", () => {
    fails(run(SCENARIOS, ["--tests", "no-such-folder"], change()), /no-such-folder/);
  });

  it("RF-10.E3: from a package with its own specs, those are checked", () => {
    const root = scratch();
    init(root);
    put(root, "pkg/specs/changes/002-b/spec.md", SCENARIO_SPEC);
    put(root, "pkg/src/b.test.js", 'describe("002-b", () => { "other"; });\n');
    const result = run(SCENARIOS, ["--strict"], path.join(root, "pkg/src"));
    fails(result, /RF-1\.H1: missing test/);
    expect(result.output).toContain("002-b");
  });

  // Cases the rigorkit tests covered and the first port did not.
  it("RF-10.H1: tests are searched from the found folder, not from where it runs", () => {
    const root = change(tested);
    fs.mkdirSync(path.join(root, "docs"));
    const result = run(SCENARIOS, [], path.join(root, "docs"));
    expect(result.output).toContain("✓ 001-a");
    expect(result.output).not.toContain("no scenario has a test yet");
    expect(result.status).toBe(0);
  });

  it("RF-7.E1: --strict requires a test even when none exists yet", () => {
    fails(run(SCENARIOS, ["--strict"], change()), /RF-1\.H1: missing test/);
  });

  it("RF-7.H1: a manual scenario needs no test", () => {
    const manual = SCENARIO_SPEC.replace("| happy |", "| happy [manual] |");
    const result = run(SCENARIOS, ["specs/changes/001-a/spec.md"], change(undefined, manual));
    expect(result.output).toContain("manual: RF-1.H1");
    expect(result.status).toBe(0);
  });

  it("RF-1.E1: a test nested in folders is frozen too", () => {
    const f = fixture();
    put(f.root, "src/a/b/deep.test.js", "// deep\n");
    commit(f.root, "fix: add a nested test");
    fails(frozen(f), /src\/a\/b\/deep\.test\.js/);
  });

  it("RF-1.F1: AMEND-7 is not written because AMEND-7-A is", () => {
    const f = fixture();
    put(f.root, "specs/changes/001-x/spec.md", "- AMEND-7-A: other\n");
    put(f.root, "src/form.test.js", "// weaker\n");
    commit(f.root, "test(amend): HU-1 AMEND-7");
    fails(frozen(f), /not found under specs/);
  });

  it("RF-5.E1: a branch word in a comment does not count", () => {
    passes(patch(hunk("+// if (a) b();\n+/* a || b */")), "trace");
  });

  it.each([
    "const out = `${visible ? show() : hide()}`;",
    "const out = `prefix ${value || fallback}`;",
    "const out = `outer ${`inner ${value ?? fallback}`}`;",
  ])("RF-5.H1: a branch inside a template expression needs a citation: %s", line => {
    fails(patch(hunk(`+${line}`)), /branch lacks/);
  });

  it("RF-5.H1: a deleted citation, or one in another block, does not count", () => {
    fails(patch(hunk("-// RF-1.H1\n+if (visible) show();")), /src\/form\.js:1/);
    fails(patch(`${hunk("+// RF-1.H1\n+if (a) run();")}@@ -20,0 +20,1 @@\n+if (b) run();\n`), /src\/form\.js:20/);
  });

  it("RF-5.E3: a cited untracked file passes and prose is not code", () => {
    const f = fixture();
    put(f.root, "src/new.js", "// RF-1.H1\nif (visible) show();\n");
    put(f.root, "notes.md", "if (anything)\n");
    passes(repository(f), "trace");
  });

  it("RF-8.F2: a blank test path fails", () => {
    fails(frozen(fixture("# Constitution\n## Test paths (frozen tests)\n- \n")), /Unsupported test glob|does not declare/);
  });

  it.each([FROZEN, TRACE])("RF-8.E1: an unknown argument fails (%s)", script => {
    fails(run(script, ["--unknown", "value"]), /Invalid or duplicate/);
  });
});

describe("015-comprobadores-en-devbooster trace reads only code", () => {
  const repository = (f: Change) => run(TRACE, ["--root", f.root, "--base", f.base], f.root);
  const patch = (text: string) => {
    const dir = scratch();
    put(dir, "review.patch", text);
    return run(TRACE, ["--diff", path.join(dir, "review.patch")], dir);
  };

  it("RF-5.E2: a large binary file in the change does not fail the trace", () => {
    const f = fixture();
    fs.writeFileSync(path.join(f.root, "picture.bin"), Buffer.alloc(17 * 1024 * 1024));
    commit(f.root, "chore: add a picture");
    passes(repository(f), "trace");
    put(f.root, "src/module.js", "if (visible) show();\n");
    commit(f.root, "feat: branch");
    fails(repository(f), /src\/module\.js:1: branch/);
  });

  it("RF-5.E2: branch words in a file that is not code do not count", () => {
    passes(patch("diff --git a/notes.md b/notes.md\n--- a/notes.md\n+++ b/notes.md\n@@ -1,1 +1,2 @@\n+if (anything) a || b\n"), "trace");
  });

  it("RF-5.H1: a cited branch inside a template expression passes", () => {
    passes(patch("diff --git a/src/a.js b/src/a.js\n--- a/src/a.js\n+++ b/src/a.js\n@@ -1,1 +1,2 @@\n+// RF-1.H1\n+const out = `${value ?? fallback}`;\n"), "trace");
  });

  it("RF-1.E1: a committed rename of a test fails and names the one that left", () => {
    const f = fixture();
    git(f.root, "mv", "src/form.test.js", "src/form.js");
    commit(f.root, "fix: hide a test");
    fails(frozen(f), /form\.test\.js: test changed/);
  });

  it("RF-3.H1: adding to a test file without a final newline is still only adding", () => {
    const f = fixture();
    put(f.root, "src/tail.test.js", "// RF-9.H1: first");
    commit(f.root, "test(red): HU-1 tail");
    put(f.root, "src/tail.test.js", "// RF-9.H1: first\n// RF-9.H2: second\n");
    commit(f.root, "test(red): HU-1 tail again");
    passes(frozen(f, { red: false }));
  });
});

describe("015-comprobadores-en-devbooster trace ignores the environment's pathspec mode", () => {
  it("RF-5.E4: GIT_LITERAL_PATHSPECS does not hide a branch", () => {
    const f = fixture();
    put(f.root, "src/module.js", "export const value = 1;\n");
    const base = commit(f.root, "fixture source");
    put(f.root, "src/module.js", "if (visible) show();\n");
    const result = spawnSync(process.execPath, [TRACE, "--root", f.root, "--base", base], {
      encoding: "utf8",
      env: { ...process.env, GIT_LITERAL_PATHSPECS: "1" },
    });
    expect(result.stderr).toMatch(/src\/module\.js:1: branch/);
    expect(result.status).toBe(1);
  });
});

describe("015-comprobadores-en-devbooster checks run nothing of the project", () => {
  it("INV-2: a program named in the repository's Git configuration is not run", () => {
    const f = fixture();
    const marker = path.join(f.root, ".git", "ran");
    const monitor = path.join(f.root, ".git", "monitor.sh");
    fs.writeFileSync(monitor, `#!/bin/sh\ntouch "${marker}"\n`, { mode: 0o755 });
    git(f.root, "config", "core.fsmonitor", monitor);
    run(TRACE, ["--root", f.root, "--base", f.base], f.root);
    frozen(f);
    expect(fs.existsSync(marker)).toBe(false);
  });
});

describe("015-comprobadores-en-devbooster checks run no hook of the project", () => {
  it.each([".git/hooks", ".git/own-hooks"])("INV-2: a post-index-change hook in %s is not run", folder => {
    const f = fixture();
    put(f.root, "src/module.js", "export const value = 1;\n");
    const base = commit(f.root, "fixture source");
    const marker = path.join(f.root, ".git", "ran");
    fs.mkdirSync(path.join(f.root, folder), { recursive: true });
    fs.writeFileSync(path.join(f.root, folder, "post-index-change"), `#!/bin/sh\ntouch "${marker}"\n`, { mode: 0o755 });
    if (folder !== ".git/hooks") git(f.root, "config", "core.hooksPath", folder);
    // An old timestamp makes Git refresh its index while it compares.
    const stale = () => fs.utimesSync(path.join(f.root, "src/module.js"), 1_000_000, 1_000_000);
    stale();
    run(TRACE, ["--root", f.root, "--base", base], f.root);
    expect(fs.existsSync(marker)).toBe(false);
    stale();
    frozen({ ...f, base }, { red: false });
    expect(fs.existsSync(marker)).toBe(false);
  });
});

describe("015-comprobadores-en-devbooster frozen tests in a repository that signs", () => {
  /** Signs and verifies anything, and notes every time it runs. */
  const signer = (mark: string) => {
    const program = path.join(scratch(), "gpg");
    fs.writeFileSync(
      program,
      `#!/bin/sh
echo "$*" >> "${mark}"
case "$*" in
  *--verify*) printf '[GNUPG:] GOODSIG 1 fixture\\n'; echo 'gpg: Good signature' >&2; exit 0 ;;
esac
cat >/dev/null
printf '\\n[GNUPG:] SIG_CREATED D 1 8 00 1 1\\n' >&2
printf -- '-----BEGIN PGP SIGNATURE-----\\n\\nfixture\\n-----END PGP SIGNATURE-----\\n'
`,
    );
    fs.chmodSync(program, 0o755);
    return program;
  };

  it("RF-2.S2: showing signatures runs no program of the repository and keeps the verdict", () => {
    const f = fixture();
    const mark = path.join(scratch(), "ran");
    git(f.root, "config", "gpg.format", "openpgp");
    git(f.root, "config", "gpg.program", signer(mark));
    git(f.root, "commit", "--amend", "--no-edit", "-S");
    f.red = git(f.root, "rev-parse", "HEAD");
    git(f.root, "config", "log.showSignature", "true");
    fs.rmSync(mark, { force: true });
    passes(frozen(f));
    passes(frozen(f, { red: false }));
    expect(fs.existsSync(mark)).toBe(false);
  });
});
