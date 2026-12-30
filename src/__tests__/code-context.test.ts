// `code context find` must work on machines without ripgrep (a shell alias does not count).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const script = path.resolve("lib/commands/code-context");
const which = (name: string) =>
  execFileSync("/bin/sh", ["-c", `command -v ${name}`], {
    encoding: "utf8",
  }).trim();

describe("code context find without ripgrep", () => {
  let root: string;
  let bin: string;

  const write = (file: string, content: string) => {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };
  // PATH holds only the named tools, so ripgrep is never found.
  const tools = (...names: string[]) => {
    fs.rmSync(bin, { recursive: true, force: true });
    fs.mkdirSync(bin);
    for (const name of names)
      fs.symlinkSync(which(name), path.join(bin, name));
  };
  const find = (symbol: string, ...rest: string[]) =>
    spawnSync(which("bash"), [script, "find", symbol, ...rest], {
      cwd: root,
      encoding: "utf8",
      env: { PATH: bin, HOME: root },
    });
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "ignore" });

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "code-context-"));
    bin = fs.mkdtempSync(path.join(os.tmpdir(), "code-context-bin-"));
    tools("git", "sort");
    write(".gitignore", "build/\n");
    write("src/a.ts", "const total = 1;\nconst subtotal = 2;\nuse(total);\n");
    write("src/b c:1.ts", "total\n");
    write("build/out.js", "total\n");
    write(".hidden/c.ts", "total\n");
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(bin, { recursive: true, force: true });
  });

  const expected = "./src/a.ts:1,3\n./src/b c:1.ts:1\n";

  it("groups whole-word matches of tracked and untracked files, skipping ignored ones", () => {
    git("init", "-q");
    git("add", ".gitignore", "src/a.ts");

    const result = find("total");

    expect(result.stdout).toBe(expected);
    expect(result.status).toBe(0);
  });

  it("works outside a Git repository", () => {
    const result = find("total");

    expect(result.stdout).toBe(expected);
    expect(result.status).toBe(0);
  });

  it("keeps the given folder or file as the path prefix", () => {
    git("init", "-q");

    expect(find("total", "src/").stdout).toBe(
      "src/a.ts:1,3\nsrc/b c:1.ts:1\n"
    );
    expect(find("total", "src/a.ts").stdout).toBe("src/a.ts:1,3\n");
  });

  it("searches an ignored folder when it is asked for by name", () => {
    git("init", "-q");

    expect(find("total", "build").stdout).toBe("build/out.js:1\n");
  });

  it("takes the symbol as literal text", () => {
    write("src/re.ts", "a.b\naxb\n");

    expect(find("a.b", "src/re.ts").stdout).toBe("src/re.ts:1\n");
  });

  it("exits 1 without output when nothing matches, and 2 for a missing path", () => {
    const none = find("missingSymbol");
    expect([none.status, none.stdout]).toEqual([1, ""]);
    expect(find("total", "nowhere").status).toBe(2);
  });

  it("says what is missing when there is neither ripgrep nor Git", () => {
    tools("sort");

    const result = find("total");

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("ripgrep");
  });
});
