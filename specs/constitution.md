# Constitution — DevBooster
Language: español
Principles (at most 15 lines), binding on spec/plan/tasks:
1. **Capas hexagonales**: los puertos viven en `src/domain/ports/*.ts`; el dominio no importa de infraestructura ni de comandos.
2. **ESM con sufijo `.js`**: los imports relativos llevan `.js` aunque el fuente sea `.ts` (`src/main.ts:3-5`, `src/infrastructure/cli/DevBoosterCLI.ts:3-8`).
3. **Registro de comandos**: commander registra los comandos (`src/infrastructure/cli/DevBoosterCLI.ts:18-28`), salvo `supports`, `code context` y `git compact`, y el despacho de plugins instalados, interceptados antes en `src/main.ts`.
4. **Delegación a bash**: `code` y `git` delegan en `lib/commands` vía `spawnSync` (`src/infrastructure/cli/run-helper.ts:16-23`).
5. **Contrato con rigorkit**: `devbooster supports <helper>` imprime `devbooster-supports-v1` (`src/main.ts:9-10`); no romper ese handshake.
6. **Config validada**: la configuración se valida con AJV contra `booster.schema.json` (`src/infrastructure/config/ConfigValidator.ts:13-18`).
7. **Generador seguro**: no escribe en un destino no vacío (`src/infrastructure/fs/FileSystemProjectGenerator.ts:21`, `:51`).
8. **Tests**: Jest ESM con `roots: src` (`jest.config.mjs:4-5`).
9. **YAML**: `yaml` ya se parsea en `src/infrastructure/cli/commands/create/project.ts:5`; reusarlo en vez de añadir otro parser.
## Critical paths (reinforced DoD)
| Path / module | Why critical | Critical-path regression |
|---|---|---|
| `src/infrastructure/fs/FileSystemProjectGenerator.ts` | Escribe en el disco del usuario y hace `git init/add/commit` (`:149-157`) | Ninguna aún: añadir test de destino no vacío antes de tocarlo |
## Test paths (frozen tests)
- `src/**/__tests__/**/*.ts`
- `src/**/*.test.ts`
- `src/**/*.spec.ts`
## Review thresholds
- review-lines: 150
