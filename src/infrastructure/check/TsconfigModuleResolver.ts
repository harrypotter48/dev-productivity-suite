// 002: RF-9.H1 (relative), RF-9.E1 (aliases through paths), RF-9.F1 (unresolved = package), RF-9.S1 (never outside the repo), D1 (extends), INV-5 (an unreadable tsconfig is an error, never silent).
import path from "node:path";

import type { FileReader } from "../../domain/ports/FileReader.js";
import type {
  ModuleResolver,
  Resolution,
} from "../../domain/ports/ModuleResolver.js";

import { loadTypeScript } from "./typescript.js";

const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json"];
const MAX_EXTENDS_DEPTH = 5;

interface Aliases {
  baseUrl?: string;
  paths?: Record<string, string[]>;
  /** Directory of the tsconfig that defines `paths`; used when no baseUrl applies. */
  pathsDir?: string;
}

const posix = path.posix;
const outside = (p: string): boolean => p === ".." || p.startsWith("../");

function packageName(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function candidates(base: string): string[] {
  const list = [
    base,
    ...EXTENSIONS.map(e => base + e),
    ...EXTENSIONS.map(e => `${base}/index${e}`),
  ];
  const js = base.match(/^(.*)\.(?:js|jsx|mjs|cjs)$/);
  if (js)
    list.push(`${js[1]}.ts`, `${js[1]}.tsx`, `${js[1]}.mts`, `${js[1]}.cts`);
  return list;
}

export class TsconfigModuleResolver implements ModuleResolver {
  private readonly cache = new Map<string, Aliases>();

  constructor(private readonly reader: FileReader) {}

  async resolve(
    root: string,
    fromFile: string,
    specifier: string,
    files: ReadonlySet<string>
  ): Promise<Resolution> {
    const first = (list: string[]) =>
      list.find(candidate => files.has(candidate));
    const strip = (p: string) => p.replace(/\.(?:[cm]?js|jsx|tsx?)$/, "");

    if (
      specifier.startsWith("./") ||
      specifier.startsWith("../") ||
      specifier === "." ||
      specifier === ".."
    ) {
      const target = posix
        .normalize(posix.join(posix.dirname(fromFile), specifier))
        .replace(/\/+$/, "");
      if (outside(target)) return { kind: "package", name: specifier };
      return { kind: "path", path: first(candidates(target)) ?? strip(target) };
    }

    const aliases = await this.aliasesFor(root, fromFile, files);
    if (aliases.paths) {
      for (const [pattern, targets] of Object.entries(aliases.paths)) {
        const star = pattern.indexOf("*");
        const capture =
          star < 0
            ? pattern === specifier
              ? ""
              : undefined
            : specifier.startsWith(pattern.slice(0, star)) &&
                specifier.endsWith(pattern.slice(star + 1)) &&
                specifier.length >= pattern.length - 1
              ? specifier.slice(
                  star,
                  specifier.length - (pattern.length - star - 1)
                )
              : undefined;
        if (capture === undefined) continue;
        // Every in-repo target is tried against the listed files; the first one that does not exist is the fallback.
        const mapped = targets
          .map(target =>
            posix.normalize(
              posix.join(
                aliases.baseUrl ?? aliases.pathsDir ?? ".",
                target.replace("*", capture)
              )
            )
          )
          .filter(target => !outside(target)); // plan D5, RF-9.S1: never leave the repository
        const found = first(mapped.flatMap(candidates));
        if (found) return { kind: "path", path: found };
        if (mapped.length > 0) return { kind: "path", path: strip(mapped[0]) };
      }
    }
    if (aliases.baseUrl !== undefined) {
      const found = first(
        candidates(posix.normalize(posix.join(aliases.baseUrl, specifier)))
      );
      if (found) return { kind: "path", path: found };
    }
    return { kind: "package", name: packageName(specifier) };
  }

  private async aliasesFor(
    root: string,
    fromFile: string,
    files: ReadonlySet<string>
  ): Promise<Aliases> {
    let dir = posix.dirname(fromFile);
    for (;;) {
      const config = dir === "." ? "tsconfig.json" : `${dir}/tsconfig.json`;
      if (files.has(config)) return this.load(root, config, files, 0);
      if (dir === ".") return {};
      dir = posix.dirname(dir);
    }
  }

  private async load(
    root: string,
    config: string,
    files: ReadonlySet<string>,
    depth: number
  ): Promise<Aliases> {
    const key = `${root}\0${config}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const dir = posix.dirname(config);
    let parsed:
      | {
          extends?: unknown;
          compilerOptions?: { baseUrl?: unknown; paths?: unknown };
        }
      | undefined;
    try {
      const ts = await loadTypeScript();
      const read = ts.parseConfigFileTextToJson(
        config,
        await this.reader.read(root, config)
      );
      if (read.error)
        throw new Error(
          ts.flattenDiagnosticMessageText(read.error.messageText, " ")
        );
      parsed = read.config;
    } catch (error) {
      // INV-5: a tsconfig that cannot be read would silently turn every alias into a package.
      throw new Error(
        `No se pudo leer ${config} para resolver alias: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    let result: Aliases = {};
    const bases = Array.isArray(parsed?.extends)
      ? parsed.extends
      : parsed?.extends === undefined
        ? []
        : [parsed.extends];
    for (const base of bases) {
      // Package extends (e.g. "@tsconfig/node20") cannot be read from the repository and do not define paths in practice.
      if (typeof base !== "string" || !base.startsWith(".")) continue;
      if (depth >= MAX_EXTENDS_DEPTH)
        throw new Error(
          `${config}: la cadena de extends supera ${MAX_EXTENDS_DEPTH} niveles`
        );
      const target = posix.normalize(
        posix.join(dir, base.endsWith(".json") ? base : `${base}.json`)
      );
      if (outside(target) || !files.has(target))
        throw new Error(
          `${config}: el extends ${JSON.stringify(base)} no está en el repositorio`
        );
      result = {
        ...result,
        ...(await this.load(root, target, files, depth + 1)),
      };
    }
    const options = parsed?.compilerOptions ?? {};
    if (typeof options.baseUrl === "string")
      result.baseUrl = posix.normalize(posix.join(dir, options.baseUrl));
    if (options.paths && typeof options.paths === "object") {
      result.paths = options.paths as Record<string, string[]>;
      result.pathsDir = dir;
    }
    this.cache.set(key, result);
    return result;
  }
}
