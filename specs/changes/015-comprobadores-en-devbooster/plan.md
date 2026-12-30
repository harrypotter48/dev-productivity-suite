# Technical plan — 015-comprobadores-en-devbooster

Rutas sin prefijo: DevBooster. `rk:` = repo rigorkit, partiendo de `fix/harness-gaps` (`26326ed`).

## Current context
- Comprobadores: `rk:packs/sdd/skills/sdd-init/scripts/{factory-checks,check-frozen-tests,check-branch-trace,check-scenarios}.mjs`. Sin dependencias, Node ≥18.
- Atajos propios de rigorkit que los importan: `rk:tools/check-{frozen-tests,branch-trace}.mjs`; CI: `rk:.github/workflows/pages.yml:46`.
- Los nombran: `rk:packs/sdd/skills/sdd-init/SKILL.md:8`, `sdd-implement/SKILL.md:10`, `sdd-init/templates/scenarios.md:27,29`, `rk:packs/sdd/README.md:23,114-118`.
- `supports` se contesta antes de resolver la versión fijada (`src/main.ts:12-17` frente a `100-115`).
- Solo `check`, `run`, `config`, `explain` y `test-rules` respetan la versión fijada (`src/infrastructure/version/run-pinned-version.ts:35`).
- Una configuración ilegible o con YAML roto se ignora salvo en `run` (`run-pinned-version.ts:87-111`).

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `lib/commands/verify/` (nuevo) | Los cuatro `.mjs`, movidos desde rigorkit; búsqueda desde la carpeta más cercana con `specs/changes`; cuatro casos que aprobaban sin revisar (pregunta 10); comentarios de traza con los IDs de esta spec | RF-1..RF-10 |
| `src/infrastructure/cli/commands/verify/verify.ts` (nuevo) | `devbooster verify tests\|trace\|scenarios`: ejecuta el script con Node y devuelve su código | RF-8, RF-9 |
| `src/main.ts`, `DevBoosterCLI.ts` | Interceptar `verify` como `code` y `git`; que salga en `--help` | RF-9 |
| `src/infrastructure/version/run-pinned-version.ts` | `verify` es fijable; la versión se lee del proyecto de `--root`; config ilegible o rota → 2; versión elegida sin `verify` → 2 | RF-11 |
| `src/infrastructure/cli/supports.ts`, `src/main.ts` | `verify-tests`, `verify-trace`, `verify-scenarios`, contestadas por la versión que correría | RF-12 |
| `README.md` | Documentar `verify` | — |
| `rk:packs/core/scripts/verify` (nuevo) | `rigorkit script verify <tests\|trace\|scenarios>`: localiza DevBooster, pregunta disponibilidad, delega o avisa con código 2 | RF-13, RF-14 |
| `rk:packs/sdd/**`, `rk:tools/`, `rk:.github/workflows/pages.yml` | Usar el script anterior, borrar los comprobadores y sus atajos, DevBooster con versión explícita en CI | RF-13, RF-15 |
| `rk:lib/update.sh` | Avisar de carpetas de skill modificadas que conservan copias | RF-15 |
| `rk:lib/clean-checkers.sh` (nuevo), `rk:bin/rigorkit`, `rk:help/` | `rigorkit clean-checkers [--dry-run] [ruta]` | RF-16..RF-20 |

## Data model
Ninguno.

## Algorithms
Versión en `verify` y en `supports verify-*`:
1. Proyecto = `--root` si se da; si no, la carpeta actual. La carpeta de trabajo del proceso no cambia, para que las rutas relativas sigan valiendo.
2. Sin configuración o sin `version:` → versión invocada. Ilegible o YAML roto → `verify` sale con 2; `supports` responde que no.
3. Elegir como `check`. Valor inválido o no instalada → 2 / no.
4. Si la elegida no es la invocada: preguntarle `supports verify-<x>`; si no → 2 / no; si sí → ejecutarla.

Limpieza:
1. La carpeta más cercana con copias, desde la indicada hasta la raíz del repo (pregunta 12). Candidatos: los cuatro nombres dentro de `specs/scripts/`; un enlace (archivo o carpeta) no se toca.
2. Versiones publicadas: cada contenido que esos nombres tuvieron en la historia de los tags del clon de rigorkit. Sin tags o clon incompleto → no borrar nada.
3. Comparar quitando CR y espacios finales. Si se conserva `factory-checks`, se conservan también los dos atajos; si se conserva un atajo, también `factory-checks`.
4. Exigir las tres `supports verify-*`. Listar borrables, conservadas y archivos con seguimiento (fuera de `specs/archive/`) que las nombran. Borrar solo con un «sí» en terminal.

## Contracts
- `devbooster verify tests --base <rev> [--red <rev>] [--root <dir>] [--constitution <file>]`
- `devbooster verify trace (--base <rev> | --diff <file>) [--root <dir>]`
- `devbooster verify scenarios [spec...] [--tests <dir>]... [--strict]`
- Salida: la de hoy. Códigos: 0 aprueba, 1 no aprueba, 2 la versión fijada impide comprobar.
- `devbooster supports verify-tests|verify-trace|verify-scenarios` → `devbooster-supports-v1`.
- `rigorkit script verify`: mismos argumentos y códigos; 2 también cuando no hay DevBooster.

## Decisions
- **Mover los `.mjs` tal cual y ejecutarlos con Node** en vez de reescribirlos en TypeScript por capas: mismo código, mismo resultado. Coste: quedan fuera de `src/` y de ESLint, con lógica de dominio en `lib/`. Reescribirlos queda para otro cambio.
- **Grupo nuevo `verify`** en vez de subcomandos de `check`: `check` ya tiene su propio `--base` con otro significado.
- **Script `verify` en el pack `core` de rigorkit**: las skills lo llaman por nombre, como `rules-check`, y la detección de DevBooster vive en un solo sitio.
- **Limpieza como orden de `rigorkit`**, no como script: escribe en el proyecto y pide confirmación; los `script` solo leen.
- **En rigorkit el cambio conserva el nombre completo** `015-comprobadores-en-devbooster`, aunque allí el número 015 ya lo use `015-project-registry`.

## Constitution
- DevBooster §4 (delegación): se amplía de bash a scripts de Node en `lib/commands`. §3: `verify` se suma a los comandos interceptados. §5: se añaden nombres; los actuales no cambian.
- **Excepción a rigorkit §2** (dependencias blandas): las comprobaciones de SDD pasan a exigir DevBooster. Lo decidió el dueño (preguntas 2 y 5 de la spec). El resto del pack sigue funcionando sin él.
- rigorkit §7: la limpieza borra archivos del proyecto, solo los publicados por rigorkit y con confirmación. §9: README, `help/` y README de los packs en el mismo cambio.

## Test strategy
- DevBooster: Jest en `src/__tests__/015-*.test.ts`, lanzando los scripts y el comando sobre repositorios Git temporales, como `code-context.test.ts`. Se portan los casos de `rk:tools/test/{check-frozen-tests,check-branch-trace,check-scenarios,factory-cli}.test.mjs` y la parte de comprobadores de `038`.
- Versión fijada: releases falsas en un `HOME` temporal, como `014-pinned-version.test.ts`.
- rigorkit: `node --test`, con un `devbooster` falso en un `HOME` temporal para `script verify` y la limpieza.
- Manual: la demostración de la spec sobre una copia de un proyecto existente.
- Cobertura de escenarios con los dos repos: `--tests src --tests ../rigorkit/tools/test`.
- Todo en serie y acotado.

## Risks and cross-layer
| Riesgo | Comprobación | Bloque |
|---|---|---|
| Al portar los tests se pierde un caso | Tabla caso antiguo → caso nuevo antes de borrar los de rigorkit | B1, B3 |
| Borrar tests de rigorkit exige enmienda aprobada: `011:39-41`, `033:112`, `038` (parte), `check-*.test.mjs`, `factory-cli.test.mjs`, `fixtures/fixture-tools.mjs:38`, `measure-content.test.mjs` si usa ese fixture | `test(amend)` aparte, que apruebas viendo la lista | B3 |
| Las skills crecen y superan su presupuesto de contenido | `rk:tools/measure-content.mjs`; compensar en la misma skill | B3 |
| B2: `PinnedContext` usa una sola carpeta para la versión fijada, para excluir releases y para el proceso hijo; `verify` sale de `main.ts` antes de resolver la versión; `--root` solo lo lee el script; la tabla de comprobaciones de `verify.ts` hace falta también en `supports` (compartirla con `run-helper.ts`); `scenarios` no tiene `--root`, así que manda la carpeta actual | Separar la carpeta de la versión de la del proceso y cubrirlo en RF-11.E2 | B2 |
| Se publica rigorkit antes que DevBooster | Orden fijo: publicar DevBooster primero | cierre |
| La limpieza borra algo del dueño | Regresión crítica: modificada, enlace, sin tags, sin terminal, `--dry-run` | B4 |
| `rk:bin/rigorkit` y `rk:lib/update.sh` son rutas críticas | Instalación real en carpeta temporal y suites 010 | B3, B4 |
| Un `devbooster` del proyecto en el `PATH` se ejecuta | Aceptar solo rutas absolutas fuera del proyecto | B3 |
