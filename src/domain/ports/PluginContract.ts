import type { Manifest, PluginResponse } from "../plugins/plugin.js";

export interface PluginContract {
  /** The manifest of `text`; what is wrong with it is a `PluginError`. */
  manifest(text: string): Manifest;
  /** The answer of a plugin, or `undefined` when it does not follow the protocol. */
  response(text: string): PluginResponse | undefined;
}
