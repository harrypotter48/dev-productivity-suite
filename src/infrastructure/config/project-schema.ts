import { readFileSync } from "node:fs";

import Ajv, { type ValidateFunction } from "ajv";

const schemaId = "https://devbooster.dev/schema/check-config-v1.json";
let ajv: Ajv | undefined;

// 010: INV-1. `run` y `check` comparten el esquema del comando local.
export function projectSchema(fragment = ""): ValidateFunction {
  if (!ajv) {
    const schema = JSON.parse(
      readFileSync(
        new URL("../../../check.schema.json", import.meta.url),
        "utf8"
      )
    );
    // The first item names the executable. The tuple intentionally permits more arguments.
    ajv = new Ajv({ allErrors: true, strictTuples: false }).addSchema(schema);
  }
  const validate = ajv.getSchema(`${schemaId}${fragment}`);
  if (!validate)
    throw new Error(
      `Esquema de DevBooster no disponible: ${fragment || schemaId}`
    );
  return validate;
}
