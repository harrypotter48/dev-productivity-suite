// 016-plugins-externos: what a plugin is and which names it may take.
// RF-7.E2, RF-13.H1, RF-16.S1.

import path from "node:path";

export const PROTOCOL = 1;
export const MANIFEST_FILE = "devbooster-plugin.json";

export interface PluginCommand {
  name: string;
  description: string;
  timeoutSeconds?: number;
}

export interface Manifest {
  name: string;
  version: string;
  protocol: number;
  entry: string;
  build?: string[][];
  commands: PluginCommand[];
}

/** RF-1.F1: asked before the format, so that a newer manifest says which protocol it wants. */
export function checkProtocol(protocol: unknown): void {
  if (typeof protocol === "number" && protocol !== PROTOCOL)
    throw new PluginError(
      `${MANIFEST_FILE} pide el protocolo ${protocol}; esta versión admite: ${PROTOCOL}`
    );
}

/** RF-1.S1: `entry` is a path that stays inside the plugin. */
export function checkEntryPath(entry: string): void {
  const normalized = path.normalize(entry);
  if (path.isAbsolute(normalized) || normalized.split(path.sep)[0] === "..")
    throw new PluginError(
      `${MANIFEST_FILE}: /entry debe quedar dentro del plugin`
    );
}

export type Kind = "folder" | "link" | "git";

export interface Entry {
  version: string;
  protocol: number;
  enabled: boolean;
  kind: Kind;
  /** A URL or an absolute path. */
  origin: string;
  /** Subfolder of the plugin inside what was installed. */
  path: string;
  commit?: string;
  tag?: string;
  /** Name of its installation folder; a link has none. */
  dir?: string;
  previousDir?: string;
}

export interface Registry {
  schema: 1;
  plugins: Record<string, Entry>;
}

export interface PluginRequest {
  protocol: number;
  command: string;
  args: string[];
  cwd: string;
  configDir: string;
  stateDir: string;
}

export interface PluginResponse {
  protocol: number;
  output: string;
  exitCode: number;
}

/** An expected failure, with the exit code it ends in: 2 for use, manifest or registry; 1 for the rest. */
export class PluginError extends Error {
  constructor(
    message: string,
    readonly exitCode = 2
  ) {
    super(message);
  }
}

/** RF-1: the format of a name, as the published contract has it. */
export const isPluginName = (name: string): boolean =>
  /^[a-z][a-z0-9-]*$/.test(name);

// RF-7: reserved besides the names the core already answers.
export const isReservedName = (
  name: string,
  core: ReadonlySet<string>
): boolean =>
  core.has(name) ||
  name === "plugin" ||
  name === "help" ||
  name.startsWith("verify-");

export const findPlugin = (
  registry: Registry,
  name: string
): Entry | undefined =>
  Object.prototype.hasOwnProperty.call(registry.plugins, name)
    ? registry.plugins[name]
    : undefined;

/** Text of a plugin shown by the core, without anything a terminal would obey. */
export const printable = (text: string): string =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");
