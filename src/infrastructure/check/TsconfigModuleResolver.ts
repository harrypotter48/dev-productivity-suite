// 002: RF-9.H1 (relative), RF-9.E1 (aliases through paths), RF-9.F1 (unresolved = package), RF-9.S1 (never outside the repo), D1 (extends).
import path from "node:path";
import type { FileReader } from "../../domain/ports/FileReader.js";
import type { ModuleResolver, Resolution } from "../../domain/ports/ModuleResolver.js";
import { loadTypeScript } from "./typescript.js";

const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json"];
const MAX_EXTENDS_DEPTH = 5;

interface Aliases {
  baseUrl?: string;
  paths?: Record<string, string[]>;
  pathsBase?: string;
}

const posix = path.posix;

function packageName(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function candidates(base: string): string[] {
  const list = [base, ...EXTENSIONS.map(e => base + e), ...EXTENSIONS.map(e => `${base}/index${e}`)];
  const js = base.match(/^(.*)\.(?:js|jsx|mjs|cjs)$/);
  if (js) list.push(`${js[1]}.ts`, `${js[1]}.tsx`, `${js[1]}.mts`, `${js[1]}.cts`);
  return list;
}

export class TsconfigModuleResolver implements ModuleResolver {
  private readonly cache = new Map<string, Aliases>();

  constructor(private readonly reader: FileReader) {}

  async resolve(root: string, fromFile: string, specifier: string, files: ReadonlySet<string>): Promise<Resolution> {
    const first = (list: string[]) => list.find(candidate => files.has(candidate));
    const strip = (p: string) => p.replace(/\.(?:[cm]?js|jsx|tsx?)$/, "");

    if (specifier.startsWith("./") || specifier.startsWith("../") || specifier === "." || specifier === "..") {
      const target = posix.normalize(posix.join(posix.dirname(fromFile), specifier));
      if (target.startsWith("..")) return { kind: "package", name: specifier };
      const found = first(candidates(target));
      return { kind: "path", path: found ?? strip(target) };
    }

    const aliases = await this.aliasesFor(root, fromFile, files);
    if (aliases.paths) {
      for (const [pattern, targets] of Object.entries(aliases.paths)) {
        const star = pattern.indexOf("*");
        const capture =
          star < 0
            ? pattern === specifier ? "" : undefined
            : specifier.startsWith(pattern.slice(0, star)) && specifier.endsWith(pattern.slice(star + 1)) &&
                specifier.length >= pattern.length - 1
              ? specifier.slice(star, specifier.length - (pattern.length - star - 1))
              : undefined;
        if (capture === undefined) continue;
        for (const target of targets) {
          const mapped = posix.normalize(posix.join(aliases.pathsBase ?? ".", target.replace("*", capture)));
          if (mapped.startsWith("..")) continue; // plan D5/RF-9.S1: never leave the repository
          return { kind: "path", path: first(candidates(mapped)) ?? strip(mapped) };
        }
      }
    }
    if (aliases.baseUrl !== undefined) {
      const found = first(candidates(posix.normalize(posix.join(aliases.baseUrl, specifier))));
      if (found) return { kind: "path", path: found };
    }
    return { kind: "package", name: packageName(specifier) };
  }

  private async aliasesFor(root: string, fromFile: string, files: ReadonlySet<string>): Promise<Aliases> {
    let dir = posix.dirname(fromFile);
    for (;;) {
      const config = dir === "." ? "tsconfig.json" : `${dir}/tsconfig.json`;
      if (files.has(config)) return this.load(root, config, files, 0);
      if (dir === ".") return {};
      dir = posix.dirname(dir);
    }
  }

  private async load(root: string, config: string, files: ReadonlySet<string>, depth: number): Promise<Aliases> {
    const cached = this.cache.get(`${root}\0${config}`);
    if (cached) return cached;
    let result: Aliases = {};
    try {
      const ts = await loadTypeScript();
      const parsed = ts.parseConfigFileTextToJson(config, await this.reader.read(root, config)).config as
        | { extends?: unknown; compilerOptions?: { baseUrl?: unknown; paths?: unknown } }
        | undefined;
      const dir = posix.dirname(config);
      let parent: Aliases = {};
      const base = parsed?.extends;
      if (typeof base === "string" && base.startsWith(".") && depth < MAX_EXTENDS_DEPTH) {
        const target = posix.normalize(posix.join(dir, base.endsWith(".json") ? base : `${base}.json`));
        if (!target.startsWith("..") && files.has(target)) parent = await this.load(root, target, files, depth + 1);
      }
      const options = parsed?.compilerOptions ?? {};
      result = { ...parent };
      if (typeof options.baseUrl === "string") result.baseUrl = posix.normalize(posix.join(dir, options.baseUrl));
      if (options.paths && typeof options.paths === "object") {
        result.paths = options.paths as Record<string, string[]>;
        result.pathsBase = result.baseUrl ?? dir;
      }
    } catch {
      result = {};
    }
    this.cache.set(`${root}\0${config}`, result);
    return result;
  }
}
