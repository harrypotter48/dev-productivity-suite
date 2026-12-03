// 006: RF-18.S1 — the ports `test-rules` uses: an in-memory repository; the analyzers read the text, nothing is executed or written (INV-3).
import type { CheckPorts } from "../../application/queries/run-check.js";
import type { FileReader } from "../../domain/ports/FileReader.js";

import { PicomatchMatcher } from "./PicomatchMatcher.js";
import { TsconfigModuleResolver } from "./TsconfigModuleResolver.js";
import { TypeScriptCodeAnalyzer } from "./TypeScriptCodeAnalyzer.js";
import { TypeScriptImportParser } from "./TypeScriptImportParser.js";
import { YamlComposeParser } from "./YamlComposeParser.js";

export function createVirtualPorts(files: Record<string, string>): CheckPorts {
  const reader: FileReader = {
    read: async (_root, file) => {
      if (!Object.prototype.hasOwnProperty.call(files, file))
        throw new Error("no se pudo leer el archivo");
      return files[file];
    },
  };
  return {
    files: {
      root: async () => "/virtual",
      list: async () => Object.keys(files),
    },
    matcher: new PicomatchMatcher(),
    reader,
    parser: new TypeScriptImportParser(),
    analyzer: new TypeScriptCodeAnalyzer(),
    resolver: new TsconfigModuleResolver(reader),
    compose: new YamlComposeParser(),
  };
}
