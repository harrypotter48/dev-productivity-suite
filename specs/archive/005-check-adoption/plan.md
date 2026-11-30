# Technical plan — 005-check-adoption

## Current context
- `runCheck` evalúa las reglas, añade los `parse-error`, ordena, cuenta por severidad y calcula el exit (`src/application/queries/run-check.ts:30`, `:42`, `:53`); no sabe de avisos, `ignore`, cambios ni `introduced`. Cada hallazgo ya lleva el `id` de su regla.
- La severidad de una regla es `blocker` por defecto y se copia a cada hallazgo en `buildFinding` (`src/domain/rules/finding.ts:12`); `RuleBase` tiene `severity` pero ningún campo de motivo (`src/domain/entities/CheckConfig.ts:5`).
- El comando renderiza texto y JSON con dos funciones (`src/infrastructure/cli/commands/check/check.ts:51`, `:74`) y declara solo `--config` y `--format` (`:121`, `:125`); el JSON se serializa con `{ schema, findings, summary }` y los tests de HU-1 comparan ese objeto con `toEqual` cuando no hay hallazgos.
- Git ya se usa detrás de un puerto con `execFileSync`, sin shell y con `-c core.fsmonitor=false` (`src/infrastructure/git/GitRepositoryFiles.ts`).
- Los hallazgos "de archivo" (nombres, carpetas, espejo, Compose, ejemplo, exigencias de `required-code` sin línea) llevan hoy `line: 1`, igual que un hallazgo real en la línea 1; el contrato no los distingue.
- Partida: `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md`.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/domain/entities/CheckConfig.ts` | `reason?`, `until?` e `ignore?` en `RuleBase`; tipo `IgnoreEntry` | RF-1, RF-2, RF-8 |
| `src/domain/entities/Finding.ts` | `introduced?` opcional; tipo `Notice` y `NoticeKind` | RF-9, RF-12 |
| `src/domain/rules/finding.ts` | Marca interna de hallazgo de archivo (`WeakSet`) y su lectura | RF-13 |
| `src/domain/rules/*.ts` (file-naming, folder-structure, required-code, env-mirror, env-delivery) y `context.ts` (parse-error) | Marcan sus hallazgos sin línea propia | RF-13 |
| `src/domain/ports/RepositoryChanges.ts` | Puerto: archivos cambiados respecto de una referencia, con sus líneas añadidas | RF-10, RF-12..RF-14, RF-16 |
| `src/infrastructure/git/GitRepositoryChanges.ts` | Adaptador con `git diff -U0` contra el ancestro común más archivos sin seguimiento | RF-10, RF-13, RF-14, RF-16 |
| `src/application/queries/adoption.ts` | Función pura: aplica `ignore` y genera los avisos | RF-3..RF-7 |
| `src/application/queries/introduced.ts` | Función pura: marca `introduced` y filtra por `--changed` | RF-10..RF-13, RF-15 |
| `src/application/queries/run-check.ts` | Orquesta: reglas → adopción → marcado → filtrado → resumen y exit | RF-3..RF-5, RF-10, RF-11, RF-15, RF-17 |
| `check.schema.json`, `src/infrastructure/config/CheckConfigLoader.ts` | `reason`, `until`, `ignore` en todos los tipos; validación semántica; normalización | RF-1, RF-2, RF-8 |
| `src/infrastructure/cli/commands/check/check.ts`, `src/main.ts` | Opciones `--changed` y `--base`, puerto de cambios, reloj, bloque `Avisos`, marcas `(preexistente)` y resumen separado | RF-9, RF-12, RF-15, RF-16, RF-17 |

## Data model
```yaml
- id: domain-pure
  type: import-boundaries
  from: ["src/domain/**"]
  to: ["src/infrastructure/**"]
  severity: warn                       # menor que blocker => reason obligatorio
  reason: "migración de capas 2026-Q1" # texto no vacío; solo con una rebaja
  until: 2026-12-31                    # opcional, AAAA-MM-DD, solo con reason
  ignore:                              # opcional
    - files: ["src/legacy/**"]
      reason: "se elimina en la v3"
```
Aviso JSON: `{ "kind": "downgrade|expired|ready-to-raise|ignore|ignore-unused", "rule": "<id>", "message": "...", "reason"?: "...", "until"?: "...", "count"?: n }`. Con `--base`: cada hallazgo gana `introduced` y `summary` gana `introduced` y `preexisting` (conteos por severidad). Cambios de Git: `Map<archivo, { all: boolean; added: Array<[desde, hasta]> }>`. Sin `data-model.md`: el esquema vive en `check.schema.json`.

## Algorithms
```
runCheck(ports, config, root, options):                       # options: { today, changes?: Map, introduce?: boolean }
  all = reglas + parse-errors                                  # como hoy
  { visible, notices } = applyAdoption(config.rules, all, matcher, today)
  si options.changes:
     visible = visible.map(f => introduce ? {...f, introduced: isIntroduced(f, changes)} : f)
     si options.onlyChanged: visible = visible.filter(f => isChanged(f, changes))
  ordenar; resumen por severidad; si introduce: resumen introduced/preexisting
  exit = introduce ? (blockers introducidos > 0) : (blockers > 0)

applyAdoption(rules, findings, matcher, today):
  por regla en el orden del config:
     downgraded = severity != blocker  (tiene reason por validación)
     ignores: para cada hallazgo de la regla, el primer ignore cuyo files coincide lo oculta (cuenta por entrada)
     avisos en este orden: downgrade, expired (until < today), ready-to-raise (downgraded y visibles == 0),
                           ignore (count > 0) e ignore-unused (count == 0)

isIntroduced(f, changes):
  c = changes[f.file]
  hallazgo de archivo (marca) -> c existe, o algún cambio bajo f.file + "/"
  hallazgo con línea         -> c.all o f.line dentro de algún rango añadido

GitRepositoryChanges.changedSince(root, ref):
  ref ausente o HEAD -> base = HEAD ; si no hay HEAD -> todos los archivos listados, all
  ref que empieza por "-" o que no pasa `rev-parse --verify --quiet <ref>^{commit}` -> error
  base = `git merge-base <ref> HEAD`
  git diff -U0 --no-renames --no-color <base>  -> por archivo, rangos de líneas añadidas de cada @@ -a,b +c,d @@ (d = 0 no añade)
  + git ls-files -z --others --exclude-standard -> all
```
Orden y desempate de la salida como hoy; los avisos van aparte.

## Contracts
- CLI: `devbooster check [--config <ruta>] [--format text|json] [--changed] [--base <ref>]`. Exit 0/1/2.
- Texto: `Avisos` antes de `Resumen` solo si hay avisos; los no introducidos terminan en `(preexistente)`; con `--base` la línea de resumen añade `(introducidos: …; preexistentes: …)`.
- JSON: igual que hoy salvo los campos nuevos (`notices`, `introduced`, `summary.introduced`, `summary.preexisting`), presentes solo cuando se usan.
- Puerto: `RepositoryChanges.changedSince(root, ref?) → Map<string, FileChange>`; rechaza con la causa.

## Decisions (requieren aprobación del dueño)
- **D1. Post-proceso `applyAdoption` puro en la capa de aplicación.** Las reglas no se tocan: `ignore`, avisos y rebaja se resuelven sobre los hallazgos y sus `id`. Alternativa: pasar `ignore` a cada regla, descartada por repetir la lógica en quince reglas.
- **D2. Marca interna de "hallazgo de archivo" con un `WeakSet`** (no se serializa, el contrato JSON no cambia). Se marcan solo los puntos donde una regla construye un hallazgo sin línea propia. Alternativa: un campo `scope` en el hallazgo, descartada porque cambiaría el JSON de HU-1 a HU-5.
- **D3. Puerto `RepositoryChanges` con Git:** `diff -U0 --no-renames` contra `merge-base`, `-c core.fsmonitor=false`, sin shell, `ref` validado (no empieza por `-`, `rev-parse --verify`). Un `--base` que parece una opción de Git termina en exit 2 (RF-16.S1).
- **D4. Sin `HEAD` (repo vacío), todo cuenta como cambiado**, para que `--changed` y `--base` no fallen en un repo nuevo.
- **D5. Campos nuevos opcionales y solo cuando se usan**, para que RF-17 se cumpla con los tests actuales sin enmiendas.
- **D6. `today` inyectable** (`options.today`); por defecto, la fecha local `AAAA-MM-DD`. Permite probar `until` sin reloj.
- **D7. Parseo propio de las cabeceras `@@`** y de las rutas del diff, sin librerías; una ruta que no se puede interpretar cuenta como archivo cambiado entero (conservador).
- **D8. `reason`, `until` e `ignore` en el fragmento común del esquema** de los quince tipos, con validación semántica en el loader (rebaja sin motivo, motivo sin rebaja, `until` sin motivo o inválido).
- **D9. `--changed` y `--base` comparten `changedSince`;** sin `--base`, la referencia es `HEAD`. Con ambos se marca primero y se filtra después (interpretación (f)).

## Constitution
Cumple 1 (puerto en `domain/ports`; Git solo en infraestructura), 2, 6 (AJV) y 9. Sin dependencias nuevas. Sin violaciones.

## Test strategy
Jest ESM junto al código, sin red; los de Git usan repos temporales reales; el reloj entra por parámetro.
| Escenarios | Nivel | Notas |
|---|---|---|
| RF-1, RF-2, RF-8 | integration del loader | YAML temporales |
| RF-3..RF-7 | unit | `applyAdoption` con hallazgos y reglas construidos a mano; `today` fijo |
| RF-9, RF-12 (salida), RF-17 | integration del comando | texto y JSON con `executeCheck` y puertos falsos |
| RF-10, RF-11, RF-13..RF-15 | unit de `introduced.ts` + integration de `runCheck` | cambios construidos a mano |
| RF-13, RF-14, RF-16 (Git) | integration | repo Git temporal con commits, cambios sin commit, archivo nuevo, borrado y `--base` inválido |
| NFR-1 | manual | humo con 2 000 archivos TypeScript |
Testabilidad: `runCheck` recibe `changes` y `today` como datos, así que las reglas de adopción se prueban sin Git.

## Risks and cross-layer
- **Cambio de contrato (RF-17.F1):** una config con `severity: warn` sin `reason` pasa a exit 2. Ningún test actual la usa desde YAML; las demos y los configs de prueba del dueño con `warn` necesitarán `reason`. Check: RF-17.F1 y la suite completa de 29 suites (B1).
- **Hallazgos de archivo mal marcados:** un hallazgo de línea marcado como archivo se vería introducido de más. Check: RF-13.E1/F1 y un test por regla que marca (B2).
- **Git con entrada del usuario:** `--base` llega a `git`. Check: RF-16.S1 y D3 (B2).
- **Salida y JSON:** campos nuevos solo cuando se usan. Check: RF-17.E1 y los tests de HU-1 a HU-5 sin cambios (B4).
- **Diff muy grande:** el parseo es lineal y el tope de lectura de Git es de 256 MiB como en HU-1. Check: humo de NFR-1 (B5).
