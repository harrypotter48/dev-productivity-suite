#!/usr/bin/env node

import { runContext } from "./infrastructure/cli/commands/code/context.js";
import { runCompact } from "./infrastructure/cli/commands/git/compact.js";
import { isSupportsRequest } from "./infrastructure/cli/supports.js";

async function main(args: string[]): Promise<void> {
  const [group, action, ...rest] = args;
  if (group === "supports") {
    // RF-17.H1, RF-17.E1: `supports check` answers the handshake.
    if (isSupportsRequest(action, rest)) console.log("devbooster-supports-v1");
    else process.exitCode = 1;
    return;
  }
  if (group === "code" && action === "context") return runContext(rest);
  if (group === "git" && action === "compact") return runCompact(rest);

  const { runCLI } = await import("./infrastructure/cli/DevBoosterCLI.js");
  const { ConfigValidator } = await import(
    "./infrastructure/config/ConfigValidator.js"
  );
  const { InteractiveConfigService } = await import(
    "./infrastructure/cli/InteractiveConfigService.js"
  );
  const { FileSystemProjectGenerator } = await import(
    "./infrastructure/fs/FileSystemProjectGenerator.js"
  );
  const { FileSystemAddonRepository } = await import(
    "./infrastructure/templates/FileSystemAddonRepository.js"
  );
  const { FileSystemTemplateRepository } = await import(
    "./infrastructure/templates/FileSystemTemplateRepository.js"
  );
  const { GitRepositoryFiles } = await import(
    "./infrastructure/git/GitRepositoryFiles.js"
  );
  const { PicomatchMatcher } = await import(
    "./infrastructure/check/PicomatchMatcher.js"
  );
  const { loadCheckConfig } = await import(
    "./infrastructure/config/CheckConfigLoader.js"
  );
  const { ConfinedFileReader } = await import(
    "./infrastructure/fs/ConfinedFileReader.js"
  );
  const { TypeScriptImportParser } = await import(
    "./infrastructure/check/TypeScriptImportParser.js"
  );
  const { TypeScriptCodeAnalyzer } = await import(
    "./infrastructure/check/TypeScriptCodeAnalyzer.js"
  );
  const { GitRepositoryChanges } = await import(
    "./infrastructure/git/GitRepositoryChanges.js"
  );
  const { YamlComposeParser } = await import(
    "./infrastructure/check/YamlComposeParser.js"
  );
  const { TsconfigModuleResolver } = await import(
    "./infrastructure/check/TsconfigModuleResolver.js"
  );
  const reader = new ConfinedFileReader();
  const validator = new ConfigValidator();
  await runCLI(
    args,
    {
      templates: new FileSystemTemplateRepository(),
      addons: new FileSystemAddonRepository(),
      generator: new FileSystemProjectGenerator(),
      validateConfig: config => validator.validate(config),
    },
    new InteractiveConfigService(),
    validator,
    {
      files: new GitRepositoryFiles(),
      matcher: new PicomatchMatcher(),
      reader,
      parser: new TypeScriptImportParser(),
      analyzer: new TypeScriptCodeAnalyzer(),
      compose: new YamlComposeParser(),
      changes: new GitRepositoryChanges(),
      resolver: new TsconfigModuleResolver(reader),
      loadConfig: loadCheckConfig,
    }
  );
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
