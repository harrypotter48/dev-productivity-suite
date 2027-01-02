// 016-plugins-externos: runs the real CLI, transpiled into a temporary copy, against a temporary HOME.
// Support of the scenarios from RF-1.H1 to RF-19.S1; its branches only prepare and observe them.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import ts from "typescript";

const repo = path.resolve(process.cwd());

export interface Limits {
  commandSeconds?: number;
  outputBytes?: number;
  installSeconds?: number;
  gitTransports?: string;
}

export interface Result {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  all: string;
}

export interface RunOptions {
  cwd?: string;
  env?: Record<string, string | undefined>;
  input?: string;
}

const write = (file: string, content: string): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

function transpile(from: string, to: string): void {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__" && entry.name !== "test-support")
        transpile(source, path.join(to, entry.name));
    } else if (entry.name.endsWith(".ts") && !/\.(test|d)\.ts$/.test(entry.name)) {
      const out = ts.transpileModule(fs.readFileSync(source, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      });
      write(path.join(to, entry.name.replace(/\.ts$/, ".js")), out.outputText);
    }
  }
}

/** A copy of the CLI; `limits` replaces the ones of the product. */
function buildCli(limits: Limits): string {
  const cache = path.join(repo, "node_modules", ".cache");
  fs.mkdirSync(cache, { recursive: true });
  const root = fs.mkdtempSync(path.join(cache, "devbooster-016-"));
  transpile(path.join(repo, "src"), path.join(root, "dist"));
  for (const file of fs.readdirSync(repo))
    if (file === "package.json" || file.endsWith(".schema.json"))
      fs.copyFileSync(path.join(repo, file), path.join(root, file));
  fs.cpSync(path.join(repo, "lib"), path.join(root, "lib"), { recursive: true });
  if (Object.keys(limits).length > 0) {
    const values = {
      commandSeconds: 300,
      outputBytes: 10 * 1024 * 1024,
      installSeconds: 600,
      gitTransports: "https:ssh:file",
      ...limits,
    };
    write(
      path.join(root, "dist", "domain", "plugins", "limits.js"),
      Object.entries(values)
        .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`)
        .join("\n")
    );
  }
  return root;
}

export interface PluginOptions {
  name?: string;
  version?: string;
  protocol?: number;
  commands?: { name: string; description: string; timeoutSeconds?: number }[];
  build?: string[][];
  entry?: string;
  /** Body of the entry; `request` holds what DevBooster sent and `reply(output, exitCode)` answers. */
  script?: string;
  files?: Record<string, string>;
  manifest?: Record<string, unknown>;
}

const PRELUDE = `import fs from "node:fs";
const request = JSON.parse(fs.readFileSync(0, "utf8"));
const reply = (output, exitCode = 0) =>
  process.stdout.write(JSON.stringify({ protocol: 1, output, exitCode }));
`;

export function writePlugin(dir: string, options: PluginOptions = {}): string {
  const entry = options.entry ?? "main.mjs";
  const manifest = {
    name: options.name ?? "demo",
    version: options.version ?? "1.0.0",
    protocol: options.protocol ?? 1,
    entry,
    ...(options.build ? { build: options.build } : {}),
    commands: options.commands ?? [{ name: "eco", description: "Repite lo recibido" }],
    ...options.manifest,
  };
  write(path.join(dir, "devbooster-plugin.json"), JSON.stringify(manifest, null, 2));
  if (!entry.startsWith(".."))
    write(
      path.join(dir, entry),
      PRELUDE + (options.script ?? "reply(JSON.stringify(request));")
    );
  for (const [file, content] of Object.entries(options.files ?? {}))
    write(path.join(dir, file), content);
  return dir;
}

export interface Sandbox {
  base: string;
  home: string;
  /** Folder the commands run in. */
  work: string;
  /** `~/.devbooster` of the sandbox. */
  data: string;
  env: Record<string, string>;
  run(args: string[], options?: RunOptions): Promise<Result>;
  start(args: string[], options?: RunOptions): { child: ChildProcess; done: Promise<Result> };
  /** Writes a plugin under the sandbox and returns its folder. */
  plugin(folder: string, options?: PluginOptions): string;
  git(dir: string, ...args: string[]): string;
  registry(): { schema: number; plugins: Record<string, Record<string, unknown>> };
  dispose(): void;
}

export function createSandbox(limits: Limits = {}): Sandbox {
  const cli = buildCli(limits);
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-016-")));
  const home = path.join(base, "home");
  const work = path.join(base, "work");
  fs.mkdirSync(home);
  fs.mkdirSync(work);
  const env: Record<string, string> = {
    HOME: home,
    PATH: process.env.PATH ?? "",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.test",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.test",
  };

  const start: Sandbox["start"] = (args, options = {}) => {
    const merged: Record<string, string> = { ...env };
    for (const [key, value] of Object.entries(options.env ?? {}))
      if (value === undefined) delete merged[key];
      else merged[key] = value;
    const child = spawn(process.execPath, [path.join(cli, "dist", "main.js"), ...args], {
      cwd: options.cwd ?? work,
      env: merged,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout!.setEncoding("utf8").on("data", chunk => (stdout += chunk));
    child.stderr!.setEncoding("utf8").on("data", chunk => (stderr += chunk));
    child.stdin!.on("error", () => undefined);
    child.stdin!.end(options.input ?? "");
    const done = new Promise<Result>(resolve =>
      child.on("close", (code, signal) =>
        resolve({ code, signal, stdout, stderr, all: stdout + stderr })
      )
    );
    return { child, done };
  };

  return {
    base,
    home,
    work,
    data: path.join(home, ".devbooster"),
    env,
    start,
    run: (args, options) => start(args, options).done,
    plugin: (folder, options) => writePlugin(path.join(base, folder), options),
    git: (dir, ...args) =>
      execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: "pipe" }).trim(),
    registry() {
      return JSON.parse(fs.readFileSync(path.join(home, ".devbooster", "registry.json"), "utf8"));
    },
    dispose() {
      fs.rmSync(base, { recursive: true, force: true });
      fs.rmSync(cli, { recursive: true, force: true });
    },
  };
}
