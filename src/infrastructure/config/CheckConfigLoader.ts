// 001: RF-2.H1, RF-2.F1, RF-3.F1 (config location), RF-4.E1, RF-4.F1, RF-4.S1, RF-7.F1, RF-8.F1, RF-9.E1, RF-9.F1, INV-1.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv, { type ErrorObject, type ValidateFunction } from "ajv";
import picomatch from "picomatch";
import yaml from "yaml";

import type {
  CdkAllowEntry,
  CheckConfig,
  EnvConfig,
  ForbidSpec,
  IgnoreEntry,
  RuleTestCase,
  RequireSpec,
  Rule,
} from "../../domain/entities/CheckConfig.js";
import type { Severity } from "../../domain/entities/Finding.js";
import { CONVENTION_NAMES } from "../../domain/rules/code-names.js";

export type LoadResult =
  | { config: CheckConfig; errors?: undefined }
  | { config?: undefined; errors: string[] };

let validator: ValidateFunction | undefined;

function schemaValidator(): ValidateFunction {
  // No fallback schema: if the schema cannot be loaded the check must fail, never pass.
  if (!validator) {
    const schemaPath = fileURLToPath(
      new URL("../../../check.schema.json", import.meta.url)
    );
    validator = new Ajv({ allErrors: true }).compile(
      JSON.parse(fs.readFileSync(schemaPath, "utf8"))
    );
  }
  return validator;
}

const toPath = (instancePath: string): string =>
  instancePath
    .replace(/\/(\d+)/g, "[$1]")
    .replace(/\/([^/[]+)/g, ".$1")
    .replace(/^\./, "");

function formatSchemaError(error: ErrorObject): string {
  const base = toPath(error.instancePath);
  const at = (name: string) => (base ? `${base}.${name}` : name);
  switch (error.keyword) {
    case "required":
      return `${at(String(error.params.missingProperty))}: es obligatorio`;
    case "additionalProperties":
      return `${at(String(error.params.additionalProperty))}: clave desconocida`;
    case "const":
      return `${base || "root"}: debe ser ${JSON.stringify(error.params.allowedValue)}`;
    case "enum":
      return `${base || "root"}: debe ser uno de: ${(error.params.allowedValues as unknown[]).join(", ")}`;
    default:
      return `${base || "root"}: ${error.message ?? "inválido"}`;
  }
}

// eslint-disable-next-line no-control-regex -- control characters are the target of this pattern
const CONTROL = /[\u0000-\u001f\u007f]/;

function invalidPattern(pattern: string): boolean {
  return (
    pattern === "" ||
    pattern.startsWith("/") ||
    /^[A-Za-z]:[\\/]/.test(pattern) ||
    pattern.split("/").includes("..") ||
    CONTROL.test(pattern)
  );
}

// 004: RF-17.F1, RF-17.S1 — integrated rules: safe paths, coherent columns and environments.
const REQUIRED_COLUMNS = [
  "name",
  "required",
  "phase",
  "secret",
  "placeholders",
  "service",
];
const unsafePath = (value: string): boolean =>
  value === "" ||
  value === "." ||
  value.startsWith("./") ||
  value.endsWith("/") ||
  value.includes("//") ||
  value.startsWith("/") ||
  /^[A-Za-z]:/.test(value) ||
  value.includes("\\") ||
  value.split("/").includes("..") ||
  CONTROL.test(value);

function integratedRuleErrors(
  record: Record<string, unknown>,
  index: number
): string[] {
  const errors: string[] = [];
  const unsafe =
    'ruta insegura o no normalizada (vacía, absoluta, ".", con ./ al inicio, con / al final, con //, con .., con \\ o con caracteres de control)';
  const check = (field: string, value: unknown) => {
    if (typeof value === "string" && unsafePath(value))
      errors.push(`rules[${index}].${field}: ${unsafe}`);
  };
  const checkAll = (field: string, list: unknown) => {
    if (Array.isArray(list))
      list.forEach((value: unknown, at) => check(`${field}[${at}]`, value));
  };
  check("manifest", record.manifest);
  checkAll("packageGroups", record.packageGroups);
  checkAll("sourceDirs", record.sourceDirs);
  if (isObject(record.mirror)) check("mirror.file", record.mirror.file);

  const columns = Array.isArray(record.columns)
    ? record.columns.filter((c): c is string => typeof c === "string")
    : undefined;
  if (columns) {
    if (new Set(columns).size !== columns.length)
      errors.push(`rules[${index}].columns: columnas repetidas`);
    for (const column of REQUIRED_COLUMNS) {
      if (!columns.includes(column))
        errors.push(`rules[${index}].columns: falta la columna ${column}`);
    }
    if (
      record.applicationValues !== undefined &&
      !columns.includes("application")
    ) {
      errors.push(
        `rules[${index}].applicationValues: requiere la columna application`
      );
    }
  }
  if (Array.isArray(record.environments)) {
    const names = new Set<string>();
    record.environments.forEach((env: unknown, at) => {
      if (!isObject(env)) return;
      check(`environments[${at}].compose`, env.compose);
      check(`environments[${at}].example`, env.example);
      if (typeof env.name === "string") {
        if (env.name === "all" || env.name === "-")
          errors.push(
            `rules[${index}].environments[${at}].name: nombre reservado`
          );
        if (names.has(env.name))
          errors.push(
            `rules[${index}].environments: nombres de entorno repetidos`
          );
        names.add(env.name);
      }
      if (
        typeof env.aliasesColumn === "string" &&
        columns &&
        !columns.includes(env.aliasesColumn)
      ) {
        errors.push(
          `rules[${index}].environments[${at}].aliasesColumn: columna desconocida`
        );
      }
    });
  }
  return errors;
}

// 005: RF-1.H1, RF-1.E1 (downgrade needs a reason), RF-2.H1, RF-2.E1, RF-2.F1 (reason and until), RF-8.H1, RF-8.F1, RF-8.S1 (ignore).
const isRealDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

function adoptionRuleErrors(
  record: Record<string, unknown>,
  index: number
): string[] {
  const errors: string[] = [];
  // RF-5.F1: off is a downgrade and needs a reason like warn and info.
  const downgraded =
    record.severity === "warn" ||
    record.severity === "info" ||
    record.severity === "off";
  const reason = record.reason;
  const hasReason = typeof reason === "string" && reason.trim() !== "";
  if (downgraded && !hasReason) {
    errors.push(
      `rules[${index}].reason: obligatorio al rebajar la severidad (explica por qué)`
    );
  } else if (!downgraded && reason !== undefined) {
    errors.push(
      `rules[${index}].reason: solo se admite al rebajar la severidad`
    );
  }
  if (record.until !== undefined) {
    if (typeof record.until !== "string" || !isRealDate(record.until)) {
      errors.push(
        `rules[${index}].until: debe ser una fecha válida AAAA-MM-DD`
      );
    } else if (!downgraded || !hasReason) {
      errors.push(`rules[${index}].until: requiere una rebaja con reason`);
    }
  }
  if (Array.isArray(record.ignore)) {
    record.ignore.forEach((entry: unknown, at) => {
      if (!isObject(entry)) return;
      if (typeof entry.reason === "string" && entry.reason.trim() === "") {
        errors.push(
          `rules[${index}].ignore[${at}].reason: no puede estar vacío`
        );
      }
      if (Array.isArray(entry.files)) {
        entry.files.forEach((pattern: unknown, k) => {
          if (typeof pattern === "string" && invalidPattern(pattern)) {
            errors.push(
              `rules[${index}].ignore[${at}].files[${k}]: patrón inválido (vacío, absoluto, con ".." o con caracteres de control)`
            );
          }
        });
      }
    });
  }
  // 006: RF-17.S1 — virtual file paths of a test case must stay relative and inside the repo.
  if (Array.isArray(record.tests)) {
    record.tests.forEach((entry: unknown, at) => {
      if (!isObject(entry)) return;
      if (isObject(entry.files)) {
        for (const file of Object.keys(entry.files)) {
          if (unsafePath(file))
            errors.push(
              `rules[${index}].tests[${at}].files: ruta insegura ${JSON.stringify(file)}`
            );
        }
      }
      if (Array.isArray(entry.expect)) {
        entry.expect.forEach((expected: unknown, k) => {
          if (
            isObject(expected) &&
            typeof expected.file === "string" &&
            unsafePath(expected.file)
          ) {
            errors.push(
              `rules[${index}].tests[${at}].expect[${k}].file: ruta insegura`
            );
          }
        });
      }
    });
  }
  return errors;
}

const PATTERN_FIELDS = [
  "include",
  "exclude",
  "patterns",
  "folders",
  "from",
  "to",
  "except",
] as const;

// 003: RF-16.E1, RF-16.S1 — names are identifiers separated by dots, `*` standing for one segment.
const NAME =
  /^(?:\*|[A-Za-z_$][A-Za-z0-9_$]*)(?:\.(?:\*|[A-Za-z_$][A-Za-z0-9_$]*))*$/;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function codeRuleErrors(
  record: Record<string, unknown>,
  index: number
): string[] {
  const errors: string[] = [];
  const names = (path: string, list: unknown) => {
    if (!Array.isArray(list)) return;
    list.forEach((entry: unknown, at) => {
      if (typeof entry === "string" && !NAME.test(entry)) {
        errors.push(
          `rules[${index}].${path}[${at}]: nombre inválido (usa nombres separados por puntos, con * para un segmento)`
        );
      }
    });
  };
  const texts = (path: string, list: unknown) => {
    if (!Array.isArray(list)) return;
    list.forEach((entry: unknown, at) => {
      if (typeof entry === "string" && (entry === "" || CONTROL.test(entry))) {
        errors.push(
          `rules[${index}].${path}[${at}]: texto inválido (vacío o con caracteres de control)`
        );
      }
    });
  };
  if (isObject(record.forbid)) {
    names("forbid.call", record.forbid.call);
    names("forbid.new", record.forbid.new);
    names("forbid.member", record.forbid.member);
    texts("forbid.directive", record.forbid.directive);
  }
  if (isObject(record.require)) {
    const require = record.require;
    names("require.call", require.call);
    texts("require.import", require.import);
    if (Array.isArray(require.import)) {
      require.import.forEach((entry: unknown, at) => {
        if (typeof entry === "string" && entry.startsWith("!")) {
          errors.push(
            `rules[${index}].require.import[${at}]: texto inválido (no se admiten negaciones)`
          );
        }
      });
    }
    if (
      typeof require.directive === "string" &&
      CONTROL.test(require.directive)
    ) {
      errors.push(
        `rules[${index}].require.directive: texto inválido (con caracteres de control)`
      );
    }
    if (
      typeof require.exports === "string" &&
      !CONVENTION_NAMES.includes(require.exports) &&
      !/[*?]/.test(require.exports)
    ) {
      errors.push(
        `rules[${index}].require.exports: convención desconocida (usa ${CONVENTION_NAMES.join(", ")} o un glob con * o ?)`
      );
    }
  }
  return errors;
}

// 009: RF-3.F1 — an exception to the wildcard check always carries the reason it exists.
function cdkRuleErrors(
  record: Record<string, unknown>,
  index: number
): string[] {
  if (record.type !== "cdk-template") return [];
  const errors: string[] = [];
  const id = typeof record.id === "string" ? record.id : String(index);
  if (Array.isArray(record.allow)) {
    record.allow.forEach((entry: unknown, at) => {
      if (!isObject(entry)) return;
      if (typeof entry.reason !== "string" || entry.reason.trim() === "") {
        errors.push(
          `rules[${index}].allow[${at}]: la regla ${id} exige un reason en la excepción de ${String(entry.action)}`
        );
      }
    });
  }
  const warn = record["stack-warn"];
  const block = record["stack-block"];
  if (typeof warn === "number" && typeof block === "number" && warn > block) {
    errors.push(
      `rules[${index}].stack-warn: la regla ${id} no puede avisar (${warn}) después de bloquear (${block})`
    );
  }
  return errors;
}

function semanticErrors(raw: unknown): string[] {
  const rules = (raw as { rules?: unknown } | null)?.rules;
  if (!Array.isArray(rules)) return [];
  const errors: string[] = [];
  const seen = new Map<string, number[]>();
  rules.forEach((rule: unknown, index) => {
    if (typeof rule !== "object" || rule === null) return;
    const record = rule as Record<string, unknown>;
    errors.push(...codeRuleErrors(record, index));
    errors.push(...integratedRuleErrors(record, index));
    errors.push(...adoptionRuleErrors(record, index));
    errors.push(...cdkRuleErrors(record, index));
    const { id } = record;
    // 005: RF-6.S1, RF-8.S1 — `parse-error` is produced by the tool itself and cannot be a rule id (it could then be ignored or downgraded).
    if (id === "parse-error")
      errors.push(`rules[${index}].id: "parse-error" es un id reservado`);
    if (typeof id === "string") seen.set(id, [...(seen.get(id) ?? []), index]);
    // RF-14.F1: a require entry is a name or name/ (no interior slash, no . or ..).
    const entries = record.require;
    if (Array.isArray(entries)) {
      entries.forEach((entry: unknown, at) => {
        if (
          (typeof entry === "string" && !/^[^/\\]+\/?$/.test(entry)) ||
          entry === "." ||
          entry === ".."
        ) {
          errors.push(
            `rules[${index}].require[${at}]: entrada inválida (usa un nombre, o nombre/ para una subcarpeta directa)`
          );
        }
      });
    }
    for (const name of PATTERN_FIELDS) {
      const list = record[name];
      if (!Array.isArray(list)) continue;
      list.forEach((pattern: unknown, at) => {
        if (typeof pattern === "string" && invalidPattern(pattern)) {
          errors.push(
            `rules[${index}].${name}[${at}]: patrón inválido (vacío, absoluto, con ".." o con caracteres de control)`
          );
        } else if (typeof pattern === "string") {
          // RF-7.F1: a pattern picomatch cannot compile is a config error with its path, not a late crash.
          try {
            picomatch(pattern);
          } catch (error) {
            errors.push(
              `rules[${index}].${name}[${at}]: patrón no compilable (${error instanceof Error ? error.message : String(error)})`
            );
          }
        }
      });
    }
  });
  for (const [id, positions] of seen) {
    if (positions.length > 1) {
      errors.push(
        `${positions.map(p => `rules[${p}]`).join(" y ")}: el id ${JSON.stringify(id)} está duplicado`
      );
    }
  }
  return errors;
}

const DEFAULT_EXCLUDES = [
  "node_modules",
  ".git",
  ".next",
  ".turbo",
  "dist",
  "build",
  "coverage",
];
const ENV_EXCLUDES = [
  ...DEFAULT_EXCLUDES,
  "__tests__",
  "test",
  "tests",
  "fixtures",
  "e2e",
];

// RF-17.H1: defaults of the keys shared by the four env-* rules.
function envFields(rule: Record<string, unknown>): EnvConfig {
  const environments = (
    rule.environments as Array<Record<string, unknown>>
  ).map(env => ({
    name: env.name as string,
    compose: env.compose as string,
    ...(env.example === undefined ? {} : { example: env.example as string }),
    ...(env.aliasesColumn === undefined
      ? {}
      : { aliasesColumn: env.aliasesColumn as string }),
    services: env.services as Record<string, string>,
    allowEnvFile: (env.allowEnvFile as boolean | undefined) ?? false,
  }));
  return {
    manifest: rule.manifest as string,
    columns: rule.columns as string[],
    delimiter: (rule.delimiter as string | undefined) ?? "|",
    ...(rule.applicationValues === undefined
      ? {}
      : { applicationValues: rule.applicationValues as string[] }),
    sourceDirs: rule.sourceDirs as string[],
    readers: (rule.readers as string[] | undefined) ?? [],
    excludeDirs: (rule.excludeDirs as string[] | undefined) ?? ENV_EXCLUDES,
    environments,
    placeholderPrefixes: (rule.placeholderPrefixes as string[] | undefined) ?? [
      "CHANGE_THIS",
      "your-",
    ],
    detectSecretLikeValues:
      (rule.detectSecretLikeValues as boolean | undefined) ?? true,
    ...(rule.mirror === undefined
      ? {}
      : { mirror: rule.mirror as { file: string; exportName: string } }),
  };
}

export async function loadCheckConfig(
  root: string,
  cwd: string,
  configPath?: string
): Promise<LoadResult> {
  const target = configPath
    ? path.resolve(cwd, configPath)
    : path.join(root, ".devbooster", "config.yaml");
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(target);
  } catch {
    return {
      errors: [
        `No se encontró el config: ${target}. Créalo con \`schema: 1\` y una lista \`rules\`.`,
      ],
    };
  }
  if (!stat.isFile())
    return { errors: [`${target}: no es un archivo legible`] };

  let text: string;
  try {
    text = await fs.promises.readFile(target, "utf8");
  } catch (error) {
    return {
      errors: [
        `${target}: no se pudo leer (${error instanceof Error ? error.message : String(error)})`,
      ],
    };
  }

  // The ambient declaration of "yaml" only exposes parse/stringify, so parse() errors carry the position.
  let raw: unknown;
  try {
    // 004: merge keys (`<<`) are enabled so env-* rules can share a YAML anchor; the ambient declaration lacks the options.
    raw = (
      yaml as unknown as { parse(text: string, options?: object): unknown }
    ).parse(text, { merge: true });
  } catch (error) {
    const { linePos, message } = error as {
      linePos?: Array<{ line: number; col: number }>;
      message?: string;
    };
    const pos = linePos?.[0];
    return {
      errors: [
        `YAML inválido en línea ${pos?.line ?? "?"}, columna ${pos?.col ?? "?"}: ${String(message ?? error).split("\n")[0]}`,
      ],
    };
  }

  // 006: `extends` and `version` need the config resolver; this single-file loader must not ignore them silently.
  if (isObject(raw)) {
    const unsupported = ["extends", "version"].filter(key => key in raw);
    if (unsupported.length > 0) {
      return {
        errors: unsupported.map(
          key =>
            `${key}: solo se admite al resolver los configs del repositorio, no con este cargador de un solo archivo`
        ),
      };
    }
  }
  return validateConfigDocument(raw);
}

/** 006: validates and normalizes an already-parsed document (used by the single-config loader and by the resolver). */
export function validateConfigDocument(raw: unknown): LoadResult {
  // RF-14.E1: all schema errors are listed; the `if` wrapper error adds no information and is dropped.
  const validate = schemaValidator();
  const errors = [
    ...(validate(raw)
      ? []
      : (validate.errors ?? [])
          .filter(error => error.keyword !== "if")
          .map(formatSchemaError)),
    ...semanticErrors(raw),
  ];
  if (errors.length > 0) return { errors };

  // RF-15.E1: severity defaults to blocker; RF-1.H1, RF-2.H1, RF-3.H1: message, hint and adr pass through only when declared.
  const rules: Rule[] = (
    raw as { rules: Array<Record<string, unknown>> }
  ).rules.map(rule => {
    const base = {
      id: rule.id as string,
      // RF-5.H1 (loader), RF-17.H1: tests pass through only when declared.
      // 006: `off` keeps the rule (for notices and `config`) but marks it as never evaluated.
      severity:
        rule.severity === "off"
          ? ("blocker" as Severity)
          : ((rule.severity as Severity | undefined) ?? "blocker"),
      ...(rule.severity === "off" ? { off: true } : {}),
      ...(rule.tests === undefined
        ? {}
        : { tests: rule.tests as RuleTestCase[] }),
      exclude: (rule.exclude as string[] | undefined) ?? [],
      ...(rule.message === undefined
        ? {}
        : { message: rule.message as string }),
      ...(rule.hint === undefined ? {} : { hint: rule.hint as string }),
      ...(rule.adr === undefined ? {} : { adr: rule.adr as string }),
      // RF-3.H1, RF-8.H1: reason, until and ignore pass through only when declared.
      ...(rule.reason === undefined ? {} : { reason: rule.reason as string }),
      ...(rule.until === undefined ? {} : { until: rule.until as string }),
      ...(rule.ignore === undefined
        ? {}
        : { ignore: rule.ignore as IgnoreEntry[] }),
    };
    switch (rule.type) {
      case "folder-structure":
        return {
          ...base,
          type: "folder-structure" as const,
          folders: rule.folders as string[],
          require: rule.require as string[],
        };
      case "import-boundaries":
        return {
          ...base,
          type: "import-boundaries" as const,
          from: rule.from as string[],
          to: rule.to as string[],
          except: (rule.except as string[] | undefined) ?? [],
        };
      case "workspace-deps":
        return {
          ...base,
          type: "workspace-deps" as const,
          packageGroups: rule.packageGroups as string[],
          internalPrefixes:
            (rule.internalPrefixes as string[] | undefined) ?? [],
          sourceDirs: (rule.sourceDirs as string[] | undefined) ?? [
            "src",
            "app",
          ],
          excludeDirs:
            (rule.excludeDirs as string[] | undefined) ?? DEFAULT_EXCLUDES,
        };
      // 009: RF-1.H1 — the keys stack-warn and stack-block map to camelCase, with the defaults of the spec.
      case "cdk-template":
        return {
          ...base,
          type: "cdk-template" as const,
          ...(rule.synth === undefined ? {} : { synth: rule.synth as string }),
          timeout: (rule.timeout as number | undefined) ?? 180,
          stackWarn: (rule["stack-warn"] as number | undefined) ?? 400,
          stackBlock: (rule["stack-block"] as number | undefined) ?? 480,
          allow: (rule.allow as CdkAllowEntry[] | undefined) ?? [],
        };
      case "env-declared":
      case "env-mirror":
      case "env-delivery":
      case "env-secrets":
        return { ...base, type: rule.type, ...envFields(rule) } as Rule;
      // RF-16.H1, RF-17.E1: the code rule types normalize with the same defaults.
      case "forbidden-code":
        return {
          ...base,
          type: "forbidden-code" as const,
          include: rule.include as string[],
          forbid: rule.forbid as ForbidSpec,
        };
      case "required-code":
        return {
          ...base,
          type: "required-code" as const,
          include: rule.include as string[],
          require: rule.require as RequireSpec,
        };
      default:
        return {
          ...base,
          type: "file-naming" as const,
          include: rule.include as string[],
          patterns: rule.patterns as string[],
        };
    }
  });
  return { config: { schema: 1, rules } };
}
