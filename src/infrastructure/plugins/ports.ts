// 016: the adapters of the plugin ports, in one place for the commands and for the dispatch.
import { AjvPluginContract } from "./AjvPluginContract.js";
import { FileSystemPluginOperations } from "./FileSystemPluginOperations.js";
import { FileSystemPluginSource } from "./FileSystemPluginSource.js";
import { FileSystemPluginStore } from "./FileSystemPluginStore.js";
import { ProcessPluginBuilder } from "./ProcessPluginBuilder.js";
import { ProcessPluginRunner } from "./ProcessPluginRunner.js";

export const pluginPorts = () => ({
  store: new FileSystemPluginStore(),
  source: new FileSystemPluginSource(),
  contract: new AjvPluginContract(),
  builder: new ProcessPluginBuilder(),
  runner: new ProcessPluginRunner(),
  operations: new FileSystemPluginOperations(),
});
