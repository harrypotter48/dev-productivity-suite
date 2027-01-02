# DevBooster

DevBooster is a command line tool for TypeScript and JavaScript repositories. Its main command, `devbooster check`, runs the mechanical rules of a repository (file names, folder structure, import boundaries, forbidden or required code, workspace dependencies and environment variables) from a single versioned YAML file, with no language model involved. It also generates new projects from templates and ships two small query commands used by coding agents.

## What is DevBooster

- **A rule checker.** `devbooster check` reads `.devbooster/config.yaml` and reports every violation with its rule, file and line. It is built to run in a terminal, in CI, in a pre-commit hook or inside an agent workflow, and it can limit itself to what a branch introduced.
- **A project generator.** `devbooster create project` builds a Next.js, React or NestJS project from a template, with ESLint, Prettier, Jest, type checking and DevBooster checks.
- **Helpers for coding agents.** `devbooster code context` and `devbooster git compact` print short, filtered answers about code references and Git changes. [rigorkit](https://github.com/harrypotter48/rigorkit) uses them and detects them with `devbooster supports <helper>`.

The code follows a hexagonal layout: ports in `src/domain/ports`, use cases in `src/application`, and adapters (CLI, file system, Git, configuration) in `src/infrastructure`.

## Run project tasks

Declare the commands you want to run in `.devbooster/config.yaml`:

```yaml
schema: 1
run:
  test: [yarn, test]
  build: [yarn, build]
  lint: [yarn, lint]
  typecheck: [yarn, tsc, --noEmit]
```

Run `devbooster run build`, `devbooster run lint`, or `devbooster run typecheck` from the project directory. Arguments after `--` are passed through, as in `devbooster run test -- src/example.test.ts`. An undeclared task exits with a configuration error.

Success prints one line such as `ok build · 3.1s`. Successful test runs include a passed count when the runner reports one. Failure prints up to 40 unique diagnostics, the full log path, and the original exit code. Every execution saves stdout and stderr together in a separate temporary log. Agents can detect the command with `devbooster supports run`.

## Installation

### With rigorkit

If you use rigorkit, it installs and updates DevBooster for you. It takes the latest compatible release of the accepted major version (1.1.0 or newer) from this repository and checks that it works before replacing the one you have:

```bash
rigorkit install --with-devbooster --pack core --agent claude --project .
rigorkit update --with-devbooster
```

A new major version is only announced by `rigorkit update`; install it on purpose with `rigorkit update --devbooster-version X.Y.Z`. DevBooster is built on your machine, so it needs Node.js, Git and Yarn.

### From the source code

```bash
git clone https://github.com/harrypotter48/dev-productivity-suite.git
cd dev-productivity-suite
yarn install --immutable
yarn build
node dist/main.js --help
```

Run `npm link` in that folder if you want the `devbooster` command in your PATH. The repository declares Yarn 4 in `package.json` (`packageManager`); enable it with `corepack enable`.

## devbooster check

`devbooster check` finds the rules in `.devbooster/config.yaml`, applies them to the files tracked by Git and prints the findings.

```yaml
# .devbooster/config.yaml
schema: 1
rules:
  - id: naming-hooks
    type: file-naming
    include: ["src/**/hooks/**"]
    patterns: ["use*.hook.ts", "index.ts"]
  - id: domain-pure
    type: import-boundaries
    from: ["src/domain/**"]
    to: ["src/infrastructure/**"]
```

```text
blocker naming-hooks src/hooks/bad.ts:1 El nombre bad.ts no cumple la regla naming-hooks.
Summary: 1 blocker, 0 warn, 0 info
```

The default messages and hints of the built-in rules are currently written in Spanish; `message` and `hint` in a rule replace them.

### Rule types

| Type | What it checks |
|---|---|
| `file-naming` | Files under `include` must have a name that matches one of `patterns`. |
| `folder-structure` | Folders that match `folders` must contain the files or folders in `require`. |
| `import-boundaries` | Files in `from` cannot import anything that matches `to` (repository paths or packages). |
| `forbidden-code` | Forbids calls, `new`, member accesses, directives or exports in the files of `include`. |
| `required-code` | Requires a directive, exports with a format, imports or calls in the files of `include`. |
| `workspace-deps` | Each package declares the internal workspace packages it imports. |
| `env-declared`, `env-mirror`, `env-delivery`, `env-secrets` | Environment variables: declared in a manifest, mirrored, delivered to the service and free of real-looking secrets. |
| `cdk-template` | Synthesizes the CDK app of the project and checks its CloudFormation templates: wildcard IAM actions and resources, administrator roles and stack size. |

`devbooster list rules` prints the catalog and `devbooster explain <type>` shows the keys and an example of one type. Every rule accepts `id`, `severity`, `reason`, `until`, `ignore`, `message`, `hint`, `adr` and `tests`.

### CDK safety (`cdk-template`)

`cdk-template` runs `cdk synth` for you and reads the templates it produces, so the check always looks at the current code. **It executes the synth command that your own project declares**, in a temporary output folder; it needs no AWS credentials of its own and does not touch `cdk.out/`.

```yaml
# .devbooster/config.yaml
schema: 1
extends: devbooster:cdk
```

The preset declares the rule `cdk-safety`. To tune it, declare a rule with that `id`:

```yaml
rules:
  - id: cdk-safety
    type: cdk-template
    synth: npx cdk synth --quiet   # default; `--output <temporary folder>` is appended
    timeout: 180                   # seconds
    stack-warn: 400                # resources per stack
    stack-block: 480
    allow:
      - action: "xray:PutTraceSegments"
        resource: "*"
        reason: X-Ray does not accept specific resources
```

It blocks an allowed IAM action `*` or `service:*`, a resource `*`, the `AdministratorAccess` managed policy and a stack (nested stacks count on their own) with `stack-block` resources or more; it warns from `stack-warn`. Every `allow` entry needs a `reason`. A finding names the stack, the logical ID and the construct path. If the synthesis fails, runs out of time or the project has no `cdk.json`, the result is a blocker that says why, never a success. This version checks absolute facts only: widened permissions and removed resources are not compared with a previous state.

### Severity and adoption

A rule is a `blocker` by default. To adopt a rule in an existing repository, lower it to `warn`, `info` or `off` and say why; lowering a rule requires a `reason`, and `until` (a date) makes the downgrade expire. `ignore` hides the findings of a rule in some files, also with a `reason`. Only a `blocker` makes the command fail.

```yaml
  - id: naming-stores
    type: file-naming
    severity: warn
    reason: first measurement, existing files not renamed yet
    include: ["src/**/stores/**"]
    patterns: ["*.store.ts", "index.ts"]
```

### Monorepos and presets

Each package can have its own `.devbooster/config.yaml`. A config can inherit rules with `extends`, which accepts a built-in preset (`devbooster:next`, `devbooster:react`, `devbooster:nest`, `devbooster:cdk`) or the path of a versioned YAML file inside the repository; a rule with the same `id` in a closer layer replaces the inherited one. `devbooster config [path]` shows the effective rules of a directory and the layer each one comes from.

### Frontend layout (`next` and `react` presets)

The interface lives under `src/presentation/`:

- `pages/<Name>Page/index.tsx`, and components as `<Name>/index.tsx` (PascalCase) inside a `components/` folder.
- Files in `hooks/`, `types/`, `constants/`, `helpers/` and `stores/` end in `.hook`, `.type`, `.constant`, `.helper` and `.store`, or are `index.ts`. A file named `use…` is a hook and ends in `.hook`.
- No `entities/` under `src/presentation/`, and no `src/components/`, `src/pages/`, `src/hooks/` or `src/stores/`.
- In Next.js, every `app/**/page.tsx` imports its page from `src/presentation/pages/` and no components, hooks, stores or `shared` code.

A project can lower or switch off any of these rules by its `id` with a `reason`.

### Pinned version

The `version` key of the root `.devbooster/config.yaml` (`X.Y.Z`, `^X.Y.Z`, `~X.Y.Z` or `>=X.Y.Z`) says which DevBooster the project uses. `check`, `run`, `config`, `explain`, `test-rules` and `verify` run the invoked version when it satisfies `version`, and otherwise the highest installed one that does, from `~/.dev-productivity-suite/releases/`. Nothing is downloaded: if none is installed, the command fails and prints how to install it.

### Options and output

| Option | Effect |
|---|---|
| `--config <path>` | Use this config file instead of the discovery. |
| `--format json` | Print JSON (`schema`, `findings` with `rule`, `severity`, `file`, `line`, `message` and `introduced`, and a `summary`) instead of text. |
| `--base <ref>` | Mark what was introduced since `<ref>`; only introduced findings block. |
| `--changed` | Report only the findings of files changed since `HEAD`. |
| `--package <dir>` | Evaluate only that directory and the layers that apply to it. |

`devbooster test-rules` runs in memory the `tests` cases written in the rules, without touching the repository.

### Exit codes

| Code | Meaning |
|---|---|
| 0 | No blocker finding. |
| 1 | At least one blocker finding. |
| 2 | The check could not run: missing or invalid config, or not a Git repository. |

## devbooster verify

Three read-only checks for spec-driven work. Each one exits with 0 when it passes and 1 when it does not; 2 means it could not check, because of the pinned `version` or its configuration.

```bash
devbooster verify tests --base <confirmed-base> [--red <approved-test-red>] [--root <repo>] [--constitution <file>]
devbooster verify trace --base <confirmed-base> [--root <repo>]
devbooster verify scenarios [specs/changes/<id>/spec.md] [--tests <dir>]... [--strict]
```

- `tests` fails when a test listed under `## Test paths (frozen tests)` in `specs/constitution.md` has uncommitted changes, or was changed after the `test(red):` commit by a commit other than a `test(amend):` that cites something written under `specs/`. Without `--red`, a later `test(red):` that only adds lines is accepted too.
- `trace` fails when an added JavaScript or TypeScript branch cites no scenario (`RF-n.<type>k`) or invariant (`INV-n`) in its diff hunk. It also takes `--diff <patch>`.
- `scenarios` fails when a requirement lacks a happy, edge, failure or security scenario (or a justified `n/a`), or a scenario lacks a test that names it and its change. `[manual]` scenarios need none. When no spec is named, a change with no test yet only warns unless `--strict` is given; specs and tests are searched from the nearest folder with `specs/changes`.

## devbooster brain

Search and read the notes of an Obsidian vault without a language model. It never writes to the vault.

```bash
devbooster brain search "build once promote" --scope trabajo
```

```bash
devbooster brain read "Build once, promote"
```

```bash
devbooster brain find "build once promote"
```

`search` returns the most relevant notes with their type, status and lead (the quote that opens the note). `read` prints the lead, when the note applies and does not apply, and the ids of the other sections.

`find` does both in one call, to spend fewer tokens: the most relevant note with the line numbers of the file, and a summary of the next four. In its text output every line taken from a note starts with `<line>|`.

**Vault.** The first declared source wins, and no later one is tried: `--vault <absolute path>`, the `DEVBOOSTER_VAULT` variable, or `vault:` in `~/.config/devbooster/brain.yaml`. The folder must contain `.obsidian/`. Repository configuration is never read.

**What can be read.** By default only the common notes. `--scope trabajo` adds `productos/trabajo/`; `--scope personal` adds `productos/personal/` and `projects/personal/`. The root `personal/` folder needs `--include-personal` on every call. `templates/`, hidden files, `AGENTS.md`, `CLAUDE.md`, drawings and symlinks are never read. The filter works by folder: a readable note that mentions a product is returned with that text.

| Command | Options |
|---|---|
| `search "<text>"` | `--tags a,b`, `--type <type>` (`inbox` for captures, left out otherwise), `--limit 5`, `--max-chars 2000` |
| `find "<text>"` | `--tags`, `--type`, `--limit 5`, `--max-chars 6000` |
| `read <ref>...` | `--section <id>`, `--full`. A reference is a path, a title or an alias |
| all | `--vault`, `--scope`, `--include-personal`, `--format text\|json` |

Exit codes: `0` answered (also with no results), `1` a reference or section could not be read, `2` invalid call or no vault.

## Project generator

```bash
# Interactive
devbooster create project my-project

# From a configuration file, without questions
devbooster create project my-app --config booster.config.yaml --yes

# List the templates and validate a configuration file
devbooster create project --list-templates
devbooster validate booster.config.yaml
```

| Template | Base |
|---|---|
| `next` | Next.js App Router, TypeScript and Tailwind. |
| `react` | React with Vite and TypeScript. |
| `nest` | NestJS API with a health endpoint and validated `PORT` and `NODE_ENV`. |

Generated projects use Yarn 4 (through Corepack) and need Node.js 22.12 or newer.

Only `template` is required in the configuration file; everything not mentioned is on:

```yaml
# booster.config.yaml
template: next
sections:
  linting:
    tools: [eslint, prettier]
  testing:
    enabled: true # Jest
  typecheck:
    enabled: true
  checks:
    enabled: true # devbooster check with the preset of the template
  git:
    init: true
    firstCommitMessage: "Initial commit from DevBooster"
```

- The name of the destination folder is the project name (lowercase letters, numbers, `-` and `_`). The destination must be empty or missing.
- If anything fails or the creation is interrupted, what was created is removed. If only Git fails, the project stays and the commands to finish it are printed.
- The new project pins the DevBooster version that created it. Inside an existing Git repository no new repository or commit is made and no version is pinned, because `version` only belongs in the root config; with checks on, the line to add there is printed.
- `devbooster check` reads files tracked by Git, so a project created without Git needs `git init` and `git add` first.
- The checks look for real-looking secrets in `.env.example` only, not in source code.
- CI, deploy, Cypress, Vitest and Stylelint are no longer offered: asking for them is an error.

**Upgrading from 1.x.** The templates `react-next` and `react-vite` are now `next` and `react`, and so are their presets. The old `react` template (no bundler) is gone, and `devbooster:react` now demands the Vite and TypeScript structure and its rules. Update `extends` in existing projects. `next` and `react` also demand the [frontend layout](#frontend-layout-next-and-react-presets): `src/components/` now blocks.

The optional parts live in `addons/<id>/addon.json`; conflicts are detected before anything is written.

## Development

```bash
yarn install --immutable   # dependencies
yarn build                 # compile TypeScript to dist/
yarn test                  # Jest (ESM)
```

The tests live next to the code (`*.test.ts`) and the specifications of each change live in `specs/`. The repository follows spec driven development; the project rules are in `specs/constitution.md`.

## Contributing

Open a pull request against `main`. Write commit messages as [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`. The type decides the next version, which a bot proposes:

- `fix` bumps the patch version (1.1.0 to 1.1.1).
- `feat` bumps the minor version (1.1.0 to 1.2.0).
- A `!` after the type (`feat!:`) or a `BREAKING CHANGE:` footer bumps the major version.
- `docs`, `test`, `chore` and `refactor` do not change the version.

After changes reach `main`, release-please keeps one open release pull request with the new version and the changelog. The maintainer merges it when a release is wanted, and merging it creates the tag `vX.Y.Z` and the GitHub release.

## License

MIT. See [LICENSE](LICENSE).

## Plugins

A plugin adds `devbooster <plugin> <command>` without changing DevBooster. **It is trusted code: installing it gives it your permissions.**

```bash
devbooster plugin install ./my-plugin            # from a folder
devbooster plugin install ./my-plugin --link     # runs from your folder
devbooster plugin install git@host:me/mono.git --path plugins/demo   # highest demo-vX.Y.Z tag
devbooster plugin install git@host:me/mono.git --path plugins/demo --ref main
devbooster plugin list
devbooster plugin update demo
devbooster plugin disable demo
devbooster plugin enable demo
devbooster plugin remove demo                    # keeps its configuration and state
```

Installing from a folder that declares a build copies what Git lists of its repository: ignore your secret files there. A repository that holds your home folder is not copied.

### Manifest

`devbooster-plugin.json`, in the folder of the plugin; `plugin.schema.json` is its format.

```json
{
  "name": "demo",
  "version": "1.0.0",
  "protocol": 1,
  "entry": "dist/main.js",
  "build": [["yarn", "install", "--immutable"], ["yarn", "build"]],
  "commands": [{ "name": "echo", "description": "Repeats what it gets", "timeoutSeconds": 900 }]
}
```

`build` is optional: argument lists, no shell. `entry` runs with the Node that runs DevBooster.

### Protocol 1

The plugin reads `{ "protocol": 1, "command", "args", "cwd", "configDir", "stateDir" }` from standard input and writes only `{ "protocol": 1, "output": "text", "exitCode": 0 }` to standard output. Warnings go to standard error. It does not get the terminal.

### Limits and data

- A command: 5 minutes (its manifest may ask for more) and 10 MB of output.
- Installing or updating: 10 minutes. One operation at a time.
- Everything lives in `~/.devbooster/`: `plugins/` (code), `config/<plugin>/`, `state/<plugin>/`. DevBooster keeps no credentials; private repositories use the ones Git has.
- A process the plugin moves to a session of its own is not stopped with it.

### Create and check a plugin

```bash
devbooster plugin create my-plugin --path plugins
devbooster plugin test plugins/my-plugin
```

`create` writes a TypeScript plugin in `plugins/my-plugin` with an example command and its test; it installs nothing. `test` checks the manifest and runs the declared build on a copy, without running any command of the plugin. The build is code of the plugin: only test plugins you trust.
