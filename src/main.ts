#!/usr/bin/env node

import { createRequire } from "node:module";
import { homedir } from "node:os";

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
  // 006: RF-15.H1, RF-15.F1 — `list rules` and any other argument are answered here; `list` alone keeps listing the templates.
  if (group === "list" && action !== undefined) {
    const { executeList } = await import(
      "./infrastructure/cli/commands/list/list.js"
    );
    process.exitCode = executeList([action, ...rest], {
      stdout: text => void process.stdout.write(text),
      stderr: text => void process.stderr.write(text),
    });
    return;
  }
  if (group === "code" && action === "context") return runContext(rest);
  if (group === "git" && action === "compact") return runCompact(rest);
  // 015: RF-9.H1 — the checkers read their own arguments.
  if (group === "verify") {
    const { runVerify } = await import(
      "./infrastructure/cli/commands/verify/verify.js"
    );
    process.exitCode = runVerify(args.slice(1));
    return;
  }
  // 012: RF-21.H1 — loaded only for `brain`, so the other commands do not pay for it.
  if (group === "brain") {
    const { executeBrain, ignoreBrokenPipe } = await import(
      "./infrastructure/cli/commands/brain/brain.js"
    );
    ignoreBrokenPipe(process.stdout);
    process.exitCode = await executeBrain(args.slice(1), {
      stdout: text => void process.stdout.write(text),
      stderr: text => void process.stderr.write(text),
      env: process.env,
      homeDir: homedir(),
    });
    return;
  }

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
  const { GitProjectInitializer } = await import(
    "./infrastructure/git/GitProjectInitializer.js"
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
  const { ProcessSynthRunner } = await import(
    "./infrastructure/synth/ProcessSynthRunner.js"
  );
  const { YamlComposeParser } = await import(
    "./infrastructure/check/YamlComposeParser.js"
  );
  const { TsconfigModuleResolver } = await import(
    "./infrastructure/check/TsconfigModuleResolver.js"
  );
  const reader = new ConfinedFileReader();
  const files = new GitRepositoryFiles();
  const { version } = createRequire(import.meta.url)("../package.json") as {
    version: string;
  };
  // 014: RF-11.H1 — a project that pins another installed version is answered by that one.
  const { runPinnedVersion } = await import(
    "./infrastructure/version/run-pinned-version.js"
  );
  const pinned = await runPinnedVersion(args, {
    cwd: process.cwd(),
    homeDir: homedir(),
    version,
    files,
    reader,
    stderr: text => void process.stderr.write(text),
  });
  if (pinned !== undefined) {
    process.exitCode = pinned;
    return;
  }
  const { ConfigResolver } = await import(
    "./infrastructure/config/ConfigResolver.js"
  );
  const { createVirtualPorts } = await import(
    "./infrastructure/check/virtualPorts.js"
  );
  const configResolver = new ConfigResolver({
    files,
    reader,
    toolVersion: version,
  });
  const validator = new ConfigValidator();
  await runCLI(
    args,
    {
      templates: new FileSystemTemplateRepository(),
      addons: new FileSystemAddonRepository(),
      generator: new FileSystemProjectGenerator(),
      git: new GitProjectInitializer(),
      // RF-11.S1: schema errors stop the creation before writing.
      schemaErrors: async config =>
        validator.validate(config) ? [] : validator.getValidationErrors(),
    },
    new InteractiveConfigService(),
    validator,
    {
      files,
      matcher: new PicomatchMatcher(),
      reader,
      parser: new TypeScriptImportParser(),
      analyzer: new TypeScriptCodeAnalyzer(),
      compose: new YamlComposeParser(),
      synth: new ProcessSynthRunner(),
      changes: new GitRepositoryChanges(),
      resolver: new TsconfigModuleResolver(reader),
      loadConfig: loadCheckConfig,
      resolveConfig: (root, cwd, configPath) =>
        configResolver.resolve(root, cwd, configPath),
      makeTestPorts: createVirtualPorts,
    }
  );
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
