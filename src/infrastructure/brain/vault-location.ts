// 012: RF-1.H1, RF-1.F1, RF-1.S1, RF-2.E1, RF-2.F1, RF-2.F2, RF-2.S1, INV-5.
import fs from "node:fs";
import path from "node:path";

import Ajv, { type ValidateFunction } from "ajv";

import { parseYaml } from "./yaml-document.js";

export interface VaultSources {
  /** Value of --vault. */
  flag?: string;
  /** Value of DEVBOOSTER_VAULT. */
  env?: string;
  /** Home directory holding .config/devbooster/brain.yaml. */
  homeDir: string;
}

const HELP =
  "Configura el vault con --vault <ruta absoluta>, la variable DEVBOOSTER_VAULT " +
  "o la clave `vault` en ~/.config/devbooster/brain.yaml.";

export class VaultError extends Error {
  constructor(reason: string) {
    super(`${reason}. ${HELP}`);
    this.name = "VaultError";
  }
}

let validator: ValidateFunction | undefined;

function validateConfig(value: unknown): value is { vault: string } {
  validator ??= new Ajv().compile(
    JSON.parse(
      fs.readFileSync(
        new URL("../../../brain.schema.json", import.meta.url),
        "utf8"
      )
    )
  );
  return validator(value) as boolean;
}

/** Vault path declared in the user config, or undefined when there is no file. */
async function fromUserConfig(homeDir: string): Promise<string | undefined> {
  let text: string;
  try {
    text = await fs.promises.readFile(
      path.join(homeDir, ".config", "devbooster", "brain.yaml"),
      "utf8"
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new VaultError("No se puede leer el config de usuario");
  }
  const value = parseYaml(text);
  if (!validateConfig(value)) {
    throw new VaultError("El config de usuario no es válido");
  }
  return value.vault;
}

const isFolder = async (folder: string): Promise<boolean> =>
  fs.promises.stat(folder).then(
    stat => stat.isDirectory(),
    () => false
  );

async function checkRoot(declared: string, source: string): Promise<string> {
  const reject = (): never => {
    throw new VaultError(`${source} no indica la raíz de un vault legible`);
  };
  if (!path.isAbsolute(declared)) reject();
  let real = "";
  try {
    real = await fs.promises.realpath(declared);
    await fs.promises.access(real, fs.constants.R_OK | fs.constants.X_OK);
  } catch {
    reject();
  }
  if (!(await isFolder(path.join(real, ".obsidian")))) reject();
  for (let child = real; path.dirname(child) !== child; ) {
    child = path.dirname(child);
    if (await isFolder(path.join(child, ".obsidian"))) reject();
  }
  return real;
}

/** Real path of the vault root from the first declared source; no later source is tried. */
export async function locateVault(sources: VaultSources): Promise<string> {
  if (sources.flag !== undefined) return checkRoot(sources.flag, "--vault");
  if (sources.env !== undefined) {
    return checkRoot(sources.env, "DEVBOOSTER_VAULT");
  }
  const configured = await fromUserConfig(sources.homeDir);
  if (configured === undefined) {
    throw new VaultError("No hay ningún vault configurado");
  }
  return checkRoot(configured, "El config de usuario");
}
