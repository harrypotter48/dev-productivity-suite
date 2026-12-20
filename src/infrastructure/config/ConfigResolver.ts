// 006: RF-1.H1, RF-1.E1, RF-1.F1, RF-1.S1 (discovery), RF-7.H1, RF-7.E1 (no config), RF-8.H1, RF-8.F1, RF-8.S1 (extends), RF-9.H1, RF-9.F1, RF-9.S1 (presets are data inside the repo), RF-10.F1, RF-12.H1 (built-in presets), RF-13.F1, RF-13.S1 (version), INV-3.
import fs from "node:fs";
import path from "node:path";

import yaml from "yaml";

import {
  mergeLayers,
  type ConfigDocument,
  type RawRule,
} from "../../application/queries/layers.js";
import type {
  ConfigScope,
  ResolvedScopes,
} from "../../domain/entities/CheckConfig.js";
import type { FileReader } from "../../domain/ports/FileReader.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import {
  isValidVersionRange,
  satisfiesVersion,
} from "../../domain/rules/version.js";
import { BUILTIN_PRESETS } from "../presets/builtin.js";

import { validateConfigDocument } from "./CheckConfigLoader.js";
import {
  projectConfigPath as CONFIG,
  validateRunDocument,
} from "./load-run-config.js";

const MAX_EXTENDS_DEPTH = 5;
const posix = path.posix;

export interface ConfigResolverPorts {
  files: RepositoryFiles;
  reader: FileReader;
  /** Version of the running tool, compared with the `version` of the root config. */
  toolVersion: string;
}

interface Layer {
  origin: string;
  file?: string;
  rules: RawRule[];
}

interface Run {
  root: string;
  listed: Set<string>;
  errors: string[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const parseYaml = (text: string): unknown =>
  (yaml as unknown as { parse(text: string, options?: object): unknown }).parse(
    text,
    { merge: true }
  );

function yamlError(error: unknown): string {
  const { linePos, message } = error as {
    linePos?: Array<{ line: number; col: number }>;
    message?: string;
  };
  const pos = linePos?.[0];
  return `YAML inválido en línea ${pos?.line ?? "?"}, columna ${pos?.col ?? "?"}: ${String(message ?? error).split("\n")[0]}`;
}

export class ConfigResolver {
  constructor(private readonly ports: ConfigResolverPorts) {}

  async resolve(
    root: string,
    cwd: string,
    configPath?: string
  ): Promise<ResolvedScopes> {
    const listed = new Set(await this.ports.files.list(root));
    const run: Run = { root, listed, errors: [] };
    const configs = configPath
      ? [{ dir: "", file: configPath, explicit: true }]
      : [...listed]
          .filter(f => f === CONFIG || f.endsWith(`/${CONFIG}`))
          .sort()
          .map(f => ({
            dir: f === CONFIG ? "" : f.slice(0, -(CONFIG.length + 1)),
            file: f,
            explicit: false,
          }));
    if (configs.length === 0) {
      return {
        errors: [
          `No se encontró el config: ${CONFIG}. Créalo con \`schema: 1\` y una lista \`rules\`.`,
        ],
      };
    }

    const documents: ConfigDocument[] = [];
    for (const config of configs) {
      const text = config.explicit
        ? this.readExplicit(cwd, config.file, run)
        : await this.readListed(run, config.file);
      if (text === undefined) continue;
      const document = await this.parseConfig(
        run,
        config.dir,
        config.file,
        text
      );
      if (document) documents.push(document);
    }
    if (run.errors.length > 0) return { errors: run.errors };

    const merged = mergeLayers(documents);
    if (merged.errors.length > 0) return { errors: merged.errors };

    const scopes: ConfigScope[] = [];
    for (const scope of merged.scopes) {
      // Each merged rule is validated as a complete rule; the errors name the rule and the layer it comes from.
      const result = validateConfigDocument({
        schema: 1,
        rules: scope.rules.map(r => r.raw),
      });
      if (result.errors) {
        for (const message of result.errors) {
          const rule =
            scope.rules[Number(message.match(/^rules\[(\d+)\]/)?.[1])];
          const rest = message.replace(/^rules\[\d+\]/, "");
          run.errors.push(
            rule
              ? `${scope.file}: regla ${rule.raw.id} (${rule.layer})${rest}`
              : `${scope.file}: ${message}`
          );
        }
        continue;
      }
      scopes.push({
        dir: scope.dir,
        rules: (result.config?.rules ?? []).map((rule, i) => ({
          rule,
          layer: scope.rules[i].layer,
          severityLayer: scope.rules[i].severityLayer,
          shadowedDirs: scope.rules[i].shadowedDirs,
        })),
      });
    }
    return run.errors.length > 0 ? { errors: run.errors } : { scopes };
  }

  private readExplicit(
    cwd: string,
    configPath: string,
    run: Run
  ): string | undefined {
    const target = path.resolve(cwd, configPath);
    try {
      if (!fs.statSync(target).isFile()) {
        run.errors.push(`${target}: no es un archivo legible`);
        return undefined;
      }
      return fs.readFileSync(target, "utf8");
    } catch {
      run.errors.push(
        `No se encontró el config: ${target}. Créalo con \`schema: 1\` y una lista \`rules\`.`
      );
      return undefined;
    }
  }

  private async readListed(
    run: Run,
    file: string
  ): Promise<string | undefined> {
    if (!run.listed.has(file)) {
      run.errors.push(
        `El archivo ${file} no está en la lista de archivos de Git (no existe o está ignorado)`
      );
      return undefined;
    }
    try {
      return await this.ports.reader.read(run.root, file);
    } catch (error) {
      run.errors.push(
        `No se pudo leer ${file}: ${error instanceof Error ? error.message : String(error)}`
      );
      return undefined;
    }
  }

  private async parseConfig(
    run: Run,
    dir: string,
    file: string,
    text: string
  ): Promise<ConfigDocument | undefined> {
    let raw: unknown;
    try {
      raw = parseYaml(text);
    } catch (error) {
      run.errors.push(`${file}: ${yamlError(error)}`);
      return undefined;
    }
    if (!isObject(raw)) {
      run.errors.push(
        `${file}: el config debe ser un objeto con schema y rules`
      );
      return undefined;
    }
    const before = run.errors.length;
    // 010: RF-1.H1. El archivo puede declarar tareas junto con las reglas.
    for (const key of Object.keys(raw)) {
      if (!["schema", "version", "extends", "rules", "run"].includes(key))
        run.errors.push(`${file}: ${key}: clave desconocida`);
    }
    if (raw.schema !== 1) run.errors.push(`${file}: schema: debe ser 1`);
    // 010: INV-1. Valida el comando local sin llevarlo a las capas de reglas.
    if (raw.run !== undefined) {
      const problem = validateRunDocument({ schema: 1, run: raw.run });
      if (problem) run.errors.push(`${file}: ${problem}`);
    }
    if (raw.version !== undefined) {
      if (dir !== "")
        run.errors.push(
          `${file}: version: solo se admite en el config de la raíz`
        );
      else if (
        typeof raw.version !== "string" ||
        !isValidVersionRange(raw.version)
      ) {
        run.errors.push(
          `${file}: version: debe ser X.Y.Z, ^X.Y.Z, ~X.Y.Z o >=X.Y.Z`
        );
      } else if (!satisfiesVersion(raw.version, this.ports.toolVersion)) {
        run.errors.push(
          `${file}: la versión pedida ${raw.version} no la cumple la que se ejecuta (${this.ports.toolVersion})`
        );
      }
    }
    const rules = raw.rules;
    if (!Array.isArray(rules) || rules.length === 0)
      run.errors.push(
        `${file}: rules: debe ser una lista con al menos una regla`
      );
    else {
      rules.forEach((rule: unknown, index) => {
        if (!isObject(rule) || typeof rule.id !== "string" || rule.id === "")
          run.errors.push(`${file}: rules[${index}].id: es obligatorio`);
      });
    }
    const refs =
      raw.extends === undefined
        ? []
        : Array.isArray(raw.extends)
          ? raw.extends
          : [raw.extends];
    if (refs.some(ref => typeof ref !== "string"))
      run.errors.push(
        `${file}: extends: debe ser un texto o una lista de textos`
      );
    if (run.errors.length > before) return undefined;

    const layers: Layer[] = [];
    await this.resolveExtends(run, refs as string[], file, dir, [], 1, layers);
    if (run.errors.length > before) return undefined;
    layers.push({
      origin: dir === "" ? "raíz" : dir,
      file,
      rules: rules as RawRule[],
    });
    return { dir, file, layers };
  }

  /** Lower layers first: a preset's own extends are added before the preset itself. */
  private async resolveExtends(
    run: Run,
    refs: string[],
    declaring: string,
    baseDir: string,
    stack: string[],
    depth: number,
    layers: Layer[]
  ): Promise<void> {
    for (const ref of refs) {
      if (depth > MAX_EXTENDS_DEPTH) {
        run.errors.push(
          `${declaring}: extends: la cadena de presets supera los ${MAX_EXTENDS_DEPTH} niveles`
        );
        return;
      }
      if (ref.startsWith("devbooster:")) {
        const name = ref.slice("devbooster:".length);
        const preset = Object.prototype.hasOwnProperty.call(
          BUILTIN_PRESETS,
          name
        )
          ? BUILTIN_PRESETS[name]
          : undefined;
        if (!preset) {
          run.errors.push(
            `${declaring}: extends: el preset ${ref} no existe; disponibles: ${Object.keys(BUILTIN_PRESETS).join(", ")}`
          );
          continue;
        }
        this.addPreset(run, ref, undefined, preset.rules, layers);
        continue;
      }
      if (
        ref === "" ||
        ref.startsWith("/") ||
        /^[A-Za-z]:/.test(ref) ||
        ref.includes("\\")
      ) {
        run.errors.push(
          `${declaring}: extends: la ruta ${JSON.stringify(ref)} debe ser relativa al repositorio`
        );
        continue;
      }
      const target = posix.normalize(posix.join(baseDir, ref));
      if (target === ".." || target.startsWith("../")) {
        run.errors.push(
          `${declaring}: extends: la ruta ${ref} sale del repositorio`
        );
        continue;
      }
      if (stack.includes(target)) {
        run.errors.push(
          `${declaring}: extends: ciclo de presets (${[...stack, target].join(" → ")})`
        );
        continue;
      }
      const text = await this.readListed(run, target);
      if (text === undefined) continue;
      let raw: unknown;
      try {
        raw = parseYaml(text);
      } catch (error) {
        run.errors.push(`${target}: ${yamlError(error)}`);
        continue;
      }
      if (!isObject(raw)) {
        run.errors.push(
          `${target}: un preset debe ser un objeto con schema y rules`
        );
        continue;
      }
      const before = run.errors.length;
      for (const key of Object.keys(raw)) {
        if (!["schema", "rules", "extends"].includes(key))
          run.errors.push(
            `${target}: ${key}: clave no permitida en un preset (solo schema, rules y extends)`
          );
      }
      if (raw.schema !== 1) run.errors.push(`${target}: schema: debe ser 1`);
      if (
        !Array.isArray(raw.rules) ||
        raw.rules.length === 0 ||
        !raw.rules.every(isObject)
      )
        run.errors.push(`${target}: rules: debe ser una lista de reglas`);
      const nested =
        raw.extends === undefined
          ? []
          : Array.isArray(raw.extends)
            ? raw.extends
            : [raw.extends];
      if (nested.some(item => typeof item !== "string"))
        run.errors.push(
          `${target}: extends: debe ser un texto o una lista de textos`
        );
      if (run.errors.length > before) continue;
      await this.resolveExtends(
        run,
        nested as string[],
        target,
        posix.dirname(target) === "." ? "" : posix.dirname(target),
        [...stack, target],
        depth + 1,
        layers
      );
      this.addPreset(
        run,
        ref,
        target,
        raw.rules as Array<Record<string, unknown>>,
        layers
      );
    }
  }

  /** A preset defines complete rules, so it is validated on its own before it is merged. */
  private addPreset(
    run: Run,
    origin: string,
    file: string | undefined,
    rules: Array<Record<string, unknown>>,
    layers: Layer[]
  ): void {
    const result = validateConfigDocument({ schema: 1, rules });
    if (result.errors) {
      for (const message of result.errors) {
        run.errors.push(
          `${file ?? origin}: ${message.replace(/^rules\[(\d+)\]/, (_m, i) => `regla ${String(rules[Number(i)]?.id)}`)}`
        );
      }
      return;
    }
    layers.push({
      origin: `preset ${origin}`,
      file,
      rules: rules as RawRule[],
    });
  }
}
