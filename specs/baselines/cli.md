# Baseline — cli (2026-11-30, actualizado tras 013-plantillas-minimas, 014-convenciones-frontend 015-comprobadores-en-devbooster 016-plugins-externos y 019-plugin-list-remote)

Módulo: `src/main.ts` y `src/infrastructure/cli/**` (incluye `InteractiveConfigService`, `run-helper` y los comandos `create`, `code context`, `git compact`).

## What it does today
Punto de entrada del binario `devbooster` (`package.json` `bin` → `dist/main.js`). `main` intercepta `supports`, `code context` y `git compact` antes de cargar commander (`src/main.ts:9-15`); lo demás va a commander (`create project`, y los ocultos `init`, `list`, `validate`) con carga diferida de dependencias (`src/main.ts:17-29`). Un nombre que no es del núcleo (`src/infrastructure/cli/core-names.ts`) se despacha a los plugins instalados antes de commander (`src/infrastructure/cli/commands/plugin/dispatch.ts`). `code` y `git` delegan en los scripts bash de `lib/commands` (`src/infrastructure/cli/run-helper.ts:16-23`).

## Actual contract
Adaptado a un CLI: una fila por comando, no por campo.

| Comando | Definición | Intercepción en `main` | Opciones / argumentos | Salida y exit code | Consumidores |
|---|---|---|---|---|---|
| `supports <nombre>` | `src/main.ts`, `src/infrastructure/cli/supports.ts` | Sí, antes de commander | `check`, `run`, `git-compact`, `code-context`, `verify-tests`, `verify-trace` o `verify-scenarios`; los helpers exigen que el script exista | Imprime `devbooster-supports-v1`; si no, exit 1 sin salida (`main.ts:10-11`) | rigorkit (handshake, `specs/constitution.md` regla 5) |
| `code context find <symbol> [path]` | `src/infrastructure/cli/commands/code/context.ts:3-9` | Sí (`main.ts:14`) | `-h/--help` solo como primer argumento (`context.ts:4`); el resto pasa al script | Exit del script bash: 0, 2 por uso o error, 1 sin coincidencias; busca con `rg` y, sin él, con `git grep` (misma salida, test en `src/__tests__/code-context.test.ts`), 1, 127 si falta bash, 128+señal (`run-helper.ts:18-22`) | rigorkit (`code-context`), usuarios |
| `git compact <log\|diff\|status>` | `src/infrastructure/cli/commands/git/compact.ts:3-9` | Sí (`main.ts:15`) | Igual que arriba; `--full` solo para `diff` (`lib/commands/git-compact:6`) | Mismo mapeo de exit; el script devuelve el código de git (`git-compact:69`) | rigorkit (`git-compact`), usuarios |
| `check [--config <ruta>] [--format text\|json]` | `src/infrastructure/cli/commands/check/check.ts` | No (commander, `src/infrastructure/cli/DevBoosterCLI.ts`) | `--config`, `--format`, `--changed`, `--base <ref>`, `--package <dir>`; descubre los `.devbooster/config.yaml` por paquete, con `extends`; evalúa `file-naming`, `folder-structure`, `import-boundaries`, `forbidden-code`, `required-code`, `workspace-deps` y las cuatro `env-*` | 0 pasa, 1 hay un `blocker` (incluido `parse-error`), 2 uso/config/entorno (también un tsconfig ilegible); los errores de commander de `check` se remapean a 2 | rigorkit, qagate, usuarios; ver `specs/capabilities/check/spec.md` |
| `run <test\|build\|lint\|typecheck> [-- args]` | `src/infrastructure/cli/commands/run/run.ts` | No (commander) | Comando declarado en `run.<tarea>` de `.devbooster/config.yaml` del directorio actual | Exit del comando; 2 uso/config; 127, 126 o 128+señal si no arranca o lo corta una señal | rigorkit, usuarios; ver `specs/capabilities/run/spec.md` |
| `verify <tests\|trace\|scenarios>` | `src/infrastructure/cli/commands/verify/` (comando), `lib/commands/verify/` (comprobadores) | No (commander) | `tests --base <sha> [--red <sha>] [--root <dir>] [--constitution <ruta>]`; `trace --base <sha> [--root <dir>]\|--diff <patch>`; `scenarios [<spec.md>...] [--tests <dir>]... [--strict]` | 0 aprueba, 1 no, 2 si la versión fijada o su config impiden comprobar | rigorkit (`script verify`, CI); ver `specs/capabilities/verify/spec.md` |
| `brain <search\|read>` | `src/infrastructure/cli/commands/brain/` | Sí (`src/main.ts`, antes de commander) | `--vault`, `--scope`, `--include-personal`, `--format`; `search`: `--tags`, `--type`, `--limit`, `--max-chars`; `read`: `--section`, `--full` | 0 correcto, 1 referencia o sección no resuelta, 2 uso/config/sistema | Agentes y usuarios; ver `specs/capabilities/brain/spec.md` |
| `config [dir]`, `list rules`, `explain <tipo>`, `test-rules` | `src/infrastructure/cli/commands/{config,list,explain,test-rules}/` | No (`list` se atiende antes de commander en `src/main.ts`) | `--format text\|json`, `--config` según el comando | 0 correcto, 1 casos de `test-rules` fallidos, 2 uso/config | rigorkit, qagate, usuarios; ver `specs/capabilities/check/spec.md` |
| `plugin <install\|list\|update\|enable\|disable\|remove\|create\|test\|list-remote>` | `src/infrastructure/cli/commands/plugin/plugin.ts` | No (commander) | `install <origen> [--path] [--ref] [--link]`; `create <nombre> --path <carpeta>`; `test <carpeta>`; `list-remote [url] [--json]` | 0 correcto, 1 no se pudo, 2 uso/manifiesto/registro, 128+señal | Usuarios; ver `specs/capabilities/plugins/spec.md` |
| `<plugin> <comando>` | `commands/plugin/dispatch.ts` | Sí, antes de commander | Argumentos sin cambios | Texto y código del plugin; 1 si falla o excede un límite | Usuarios, agentes; `supports <plugin>` para rigorkit |
| `create project [name]` | `commands/create/project.ts` | No | `-c/--config`, `-t/--template` (`next`, `react`, `nest`), `-y/--yes`, `--list-templates` | Éxito: ruta, avisos y siguientes pasos, exit 0; errores lanzados y preguntas canceladas → exit 1; rechazar el resumen → "Operación cancelada", exit 0; SIGINT y SIGTERM abortan y deshacen lo creado. Ver `specs/capabilities/create/spec.md` | Usuarios, README |
| `init [name]` (oculto) | `project.ts:76` | No | Mismas opciones que `create project` | Igual | Alias de compatibilidad (sin consumidor verificado) |
| `list` (oculto) | `project.ts:77` | No | — | Imprime `nombre<TAB>descripción` por plantilla (`:25-29`) | Sin consumidor verificado |
| `validate <config-path>` (oculto) | `project.ts:78-85` | No | `.yaml`, `.yml` o `.json` (`:88-96`) | Válida: mensaje y exit 0; inválida: lanza error → exit 1 | `README.md:92` (lo documenta con `npx`) |

Cableado de dependencias: `FileSystemTemplateRepository`, `FileSystemAddonRepository`, `FileSystemProjectGenerator` y `ConfigValidator` se crean en `main.ts:23-29` y entran por `ProjectCreationPorts`; el CLI no importa infraestructura de fs desde el dominio.

**Versión fijada (014).** Antes de cargar la CLI, `main` lee `version` del config raíz para `check`, `run`, `config`, `explain`, `test-rules` y `verify` (y para `supports verify-*`); si otra release instalada la cumple, la ejecuta como proceso hijo con los mismos argumentos (`src/infrastructure/version/run-pinned-version.ts`). Sin ninguna, termina con 2 y el comando de instalación. `create project` escribe `version` en un proyecto que no queda dentro de un repositorio.

## Known mismatches
- **Registro de `code` y `git` solo para `--help`** (008, HW-01 resuelto): commander los declara (`DevBoosterCLI.ts`) sin `action` y `main` los intercepta antes (`main.ts:14-15`); ya no hay acciones muertas.
- **Intercepción posicional frágil**: `main` compara `group`/`action` en las posiciones 0 y 1 (`main.ts:8-15`). Con opciones globales delante (por ejemplo `devbooster --version code context …`) la intercepción no se activa y commander rechaza el comando.
- **`--help` de `code context` / `git compact`** solo funciona como primer argumento tras la acción (`context.ts:4`, `compact.ts:4`); `devbooster code context find --help` lo pasa al script bash.
- **Cancelar un prompt** (013, resuelto): cualquier pregunta cancelada lanza `Creación cancelada` y no escribe nada (`InteractiveConfigService.ts`).
- **`--template` con `--config` pisa en silencio** el `template` del archivo (`project.ts:46-48`).
- **`--yes` junto a `--list-templates`**: `--list-templates` gana y no se valida `--yes` (`project.ts:38-41`).
- **Mensaje final** (013, resuelto): los siguientes pasos salen de `domain/project/next-steps.ts`, con Corepack y Yarn.
- **Exit codes sin documentar**: 0/1 en `main.ts`, 127 y 128+señal en `run-helper.ts:20-22`, 2 en los scripts bash. No hay un contrato escrito ni tests.
- **Cobertura**: la creación tiene tests en `src/__tests__/013-*.test.ts` y `014-*.test.ts`; la ejecución real de las plantillas solo con `DEVBOOSTER_E2E=1` y en la matriz `Templates` del CI.
- **Rutas del README**: `README.md:92` usa `npx devbooster validate`, comando oculto (`project.ts:78`) que no sale en `--help`.

## Detected half-wired features
- `HW-01 · Acciones de commander para code context / git compact (cli)` — resuelto en 008 (2026-12-03): se quitaron las `action` inalcanzables; la declaración queda para `--help`.
- Propuesta (no escrita): `HW-02 · Comandos ocultos init / list (cli)` — sin consumidor verificado (`project.ts:76-77`). Decisión pendiente del dueño: mantener como alias o retirar.

## Critical path?
No. El módulo `cli` no maneja dinero, permisos ni datos reales; solo orquesta. La ruta crítica del repo está en la escritura de destino del generador (`src/infrastructure/fs/FileSystemProjectGenerator.ts`), que este módulo invoca desde `project.ts:69` y cuyo baseline queda para otro módulo.
