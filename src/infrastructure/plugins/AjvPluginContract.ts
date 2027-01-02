// 016: RF-1, RF-13 — `plugin.schema.json` is the only authority; without it nothing is accepted.
// RF-1.E1, RF-1.F1, RF-1.S1, RF-14.S1.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import Ajv, { type ValidateFunction } from "ajv";

import {
  checkEntryPath,
  checkProtocol,
  MANIFEST_FILE,
  PluginError,
  type Manifest,
  type PluginResponse,
} from "../../domain/plugins/plugin.js";
import type { PluginContract } from "../../domain/ports/PluginContract.js";

const parse = (text: string): unknown => JSON.parse(text);

export class AjvPluginContract implements PluginContract {
  private compiled?: Record<"manifest" | "response", ValidateFunction>;

  private validators() {
    if (this.compiled) return this.compiled;
    const schema = JSON.parse(
      fs.readFileSync(
        fileURLToPath(
          new URL("../../../plugin.schema.json", import.meta.url)
        ),
        "utf8"
      )
    ) as { definitions: object };
    const ajv = new Ajv({ allErrors: true });
    const compile = (name: string) =>
      ajv.compile({
        definitions: schema.definitions,
        $ref: `#/definitions/${name}`,
      });
    return (this.compiled = {
      manifest: compile("manifest"),
      response: compile("response"),
    });
  }

  manifest(text: string): Manifest {
    let value: unknown;
    try {
      value = parse(text);
    } catch (error) {
      throw new PluginError(
        `${MANIFEST_FILE} no es JSON válido: ${(error as Error).message}`
      );
    }
    const protocol = (value as { protocol?: unknown } | null)?.protocol;
    checkProtocol(protocol);
    const validate = this.validators().manifest;
    if (!validate(value))
      throw new PluginError(
        `${MANIFEST_FILE} no es válido: ${(validate.errors ?? [])
          .map(error => `${error.instancePath || "/"} ${error.message}`)
          .join("; ")}`
      );
    const manifest = value as Manifest;
    checkEntryPath(manifest.entry);
    return manifest;
  }

  name(text: string): string {
    let name: unknown;
    try {
      name = (parse(text) as { name?: unknown } | null)?.name;
    } catch {
      name = undefined;
    }
    // RF-5.H1: the main branch may be work in progress; its name picks the tags.
    if (typeof name !== "string" || !/^[a-z][a-z0-9-]*$/.test(name))
      throw new PluginError(
        `${MANIFEST_FILE} de la rama principal no dice un nombre válido`
      );
    return name;
  }

  response(text: string): PluginResponse | undefined {
    // A schema that cannot load is a broken DevBooster, not a bad answer.
    const validate = this.validators().response;
    try {
      const value = parse(text);
      return validate(value)
        ? (value as PluginResponse)
        : undefined;
    } catch {
      return undefined;
    }
  }
}
