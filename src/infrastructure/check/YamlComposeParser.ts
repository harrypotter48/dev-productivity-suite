// 004: RF-12.E1 (map, merge, list and flow forms), RF-12.E2 (env_file forms), RF-14.F1, RF-14.S1 (malformed Compose never leaks its text), INV-6.
import yaml from "yaml";

import type {
  ComposeParser,
  ComposeService,
} from "../../domain/ports/ComposeParser.js";

// The ambient declaration of "yaml" only exposes parse(text); parseDocument and its options exist in the real library.
const parseDocument = (
  yaml as unknown as {
    parseDocument(
      text: string,
      options?: object
    ): {
      errors: unknown[];
      warnings: unknown[];
      toJS(options?: object): unknown;
    };
  }
).parseDocument;
const FAILURE = "No se pudieron leer los servicios del Compose";

const asObject = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

function envKeys(service: Record<string, unknown>): string[] {
  const env = service.environment;
  if (Array.isArray(env))
    return env
      .filter((v): v is string => typeof v === "string")
      .map(v => v.split("=")[0]);
  return Object.keys(asObject(env) ?? {});
}

function hasEnvFile(service: Record<string, unknown>): boolean {
  const value = service.env_file;
  if (typeof value === "string") return value.length > 0;
  if (Array.isArray(value)) {
    return value.some(v =>
      typeof v === "string"
        ? v.length > 0
        : typeof asObject(v)?.path === "string" &&
          (asObject(v)?.path as string).length > 0
    );
  }
  return false;
}

export class YamlComposeParser implements ComposeParser {
  parse(text: string): Record<string, ComposeService> {
    let services: Record<string, unknown> | undefined;
    try {
      const document = parseDocument.call(yaml, text, {
        merge: true,
        prettyErrors: false,
        logLevel: "silent",
      });
      // A warning (for example an unresolved tag) is a failure: it also carries source text and must not reach stderr (INV-6).
      if (document.errors.length > 0 || document.warnings.length > 0) {
        throw new Error(FAILURE);
      }
      services = asObject(
        asObject(document.toJS({ maxAliasCount: 50 }))?.services
      );
    } catch {
      // Parser errors can contain YAML source, including secrets: never forward them.
      throw new Error(FAILURE);
    }
    if (!services) throw new Error(FAILURE);
    const result: Record<string, ComposeService> = {};
    for (const [name, value] of Object.entries(services)) {
      const service = asObject(value) ?? {};
      result[name] = {
        envKeys: envKeys(service),
        hasEnvFile: hasEnvFile(service),
      };
    }
    return result;
  }
}
