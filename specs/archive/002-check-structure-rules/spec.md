# Spec 002 — Reglas de estructura de devbooster check
> Status: draft · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-2 — Reglas de estructura: `folder-structure` e `import-boundaries`, con `message`/`hint`/`adr` opcionales en todas las reglas
Artifacts: spec+plan+tasks

## Context and goal
Tras el cambio 001, `devbooster check` solo comprueba nombres de archivo. Las convenciones de arquitectura que hoy revisa un agente (qué carpetas debe tener cada módulo, qué capa puede importar de cuál) siguen consumiendo tokens y variando entre ejecuciones. Esta historia añade dos tipos de regla declarativos, `folder-structure` e `import-boundaries`, y permite que cualquier regla explique su porqué con `message`, `hint` y `adr`. Decisión de origen: vault `decisions/2026-11-29 Reglas mecánicas en DevBooster, qagate como gate` (borrador). Entrevista del dueño: `specs/roadmap.md`, sección de la entrevista.

## Users / actors
- Desarrollador que declara reglas y ejecuta `check` en local.
- CI o gate (qagate) y agentes revisores que consumen la salida y el código de salida.

## User stories
- H1: Como desarrollador quiero exigir que ciertas carpetas contengan archivos o subcarpetas concretos para que cada módulo siga la estructura acordada.
- H2: Como arquitecto quiero prohibir que una zona del código importe de otra para que se respeten las capas.
- H3: Como autor de una regla quiero personalizar el mensaje, la sugerencia y enlazar la decisión para que quien la incumple entienda el porqué.

## Acceptance
Con un config que declara una regla `folder-structure` y otra `import-boundaries`, `devbooster check` reporta cada carpeta a la que le falta una entrada obligatoria y cada import prohibido (archivo y línea), usa el `message`, `hint` y `adr` de la regla cuando existen, respeta las severidades y mantiene los códigos de salida 0, 1 y 2.

## Invariants
- INV-1: `check` nunca modifica archivos del repo.
- INV-2: El mismo repo, config y versión producen la misma salida y el mismo código de salida.
- INV-3: `check` no usa la red ni ejecuta código del proyecto evaluado; leer un archivo para analizarlo no lo ejecuta.
- INV-4: Los únicos códigos de salida de `check` son 0, 1 y 2.
- INV-5: Un archivo que debía analizarse y no pudo leerse nunca cuenta como evaluado sin hallazgos.

## Functional requirements (EARS)
### Mensajes y decisión (H3)
- RF-1: DONDE una regla declara `message`, EL SISTEMA DEBERÁ usarlo como mensaje de todos sus hallazgos en lugar del mensaje por defecto.
- RF-2: DONDE una regla declara `hint`, EL SISTEMA DEBERÁ usarlo como sugerencia de todos sus hallazgos en lugar de la sugerencia por defecto.
- RF-3: DONDE una regla declara `adr`, EL SISTEMA DEBERÁ incluir el campo `adr` en cada hallazgo de esa regla (JSON) y una línea `Decisión: <adr>` (texto); SI no la declara, ENTONCES EL SISTEMA DEBERÁ omitir el campo y la línea.
### folder-structure (H1)
- RF-4: CUANDO una regla `folder-structure` declara `folders` y `require`, EL SISTEMA DEBERÁ reportar, por cada carpeta que coincide con `folders` y cada entrada de `require` que le falta, un hallazgo con la ruta de la carpeta y línea 1.
- RF-5: EL SISTEMA DEBERÁ entender una entrada de `require` que termina en `/` como una subcarpeta directa con al menos un archivo evaluable, y una entrada sin `/` final como un archivo directo con ese nombre exacto (distingue mayúsculas).
- RF-6: EL SISTEMA DEBERÁ considerar carpeta solo a un directorio que contiene al menos un archivo evaluable en cualquier nivel, y DONDE la regla declara `exclude`, EL SISTEMA DEBERÁ no evaluar las carpetas que coincidan con él.
### import-boundaries (H2)
- RF-7: CUANDO una regla `import-boundaries` declara `from` y `to`, EL SISTEMA DEBERÁ reportar un hallazgo por cada import, en un archivo que coincide con `from`, cuyo destino coincide con `to`, con el archivo y la línea de ese import.
- RF-8: EL SISTEMA DEBERÁ contar como import los `import` y `export … from` estáticos, los `import()` con texto fijo, los `require()` con texto fijo y los `import type`, e ignorar los que usan una expresión en lugar de texto fijo.
- RF-9: EL SISTEMA DEBERÁ resolver un destino relativo a la ruta de un archivo del repo (con o sin extensión, o como carpeta con `index`), un alias a la ruta que indican `baseUrl` y `paths` del tsconfig más cercano al archivo, y tratar como paquete, por su texto, todo destino que no resuelva a una ruta del repo.
- RF-10: EL SISTEMA DEBERÁ comparar `to` contra la ruta resuelta del destino cuando existe y contra el texto del paquete (como está escrito y como nombre de paquete) cuando es un paquete.
- RF-11: DONDE una regla declara `except`, EL SISTEMA DEBERÁ no reportar un import cuyo archivo de origen o cuyo destino coincide con alguno de sus patrones.
- RF-12: EL SISTEMA DEBERÁ analizar solo archivos `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs` y `.cjs`, y ignorar los demás archivos que coincidan con `from`.
- RF-13: SI un archivo que debe analizarse tiene sintaxis que el analizador no puede leer, ENTONCES EL SISTEMA DEBERÁ reportar un hallazgo `blocker` de la regla `parse-error` en ese archivo, una sola vez, y seguir evaluando el resto.
### Config y salida (H1, H2, H3)
- RF-14: SI una regla `folder-structure` o `import-boundaries` tiene un campo obligatorio ausente o vacío, una clave desconocida, un patrón inválido o una entrada de `require` inválida, o si cualquier regla tiene un `message`, `hint` o `adr` vacío o que no es texto, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 y listar los errores con su ruta, sin evaluar reglas.
- RF-15: EL SISTEMA DEBERÁ asignar a los hallazgos de las reglas nuevas la severidad de su regla (`blocker` por defecto) y terminar con código 1 solo si hay un `blocker`.

## Non-functional requirements
- NFR-1: `check` con una regla `import-boundaries` sobre 2 000 archivos TypeScript termina en menos de 10 s en la máquina de desarrollo del dueño [umbral propuesto; se mide con una prueba de humo].
- NFR-2: Los errores de config de los tipos nuevos indican la ruta del campo (por ejemplo `rules[1].to[0]`).

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | una regla con `message: "Los hooks usan *.hook.ts"` y un archivo que la incumple | se ejecuta `check` | el hallazgo lleva ese mensaje |
| RF-1.E1 | edge | dos reglas, una con `message` y otra sin | se ejecuta `check` | solo la primera usa el mensaje propio |
| RF-1.F1 | failure | `message` vacío | se ejecuta `check` | exit 2 con la ruta del campo |
| RF-1.S | n/a — el mensaje es texto de salida; el escape de caracteres de control se cubre en RF-3.S1 | | | |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | una regla con `hint` propio y un hallazgo | se ejecuta `check` | la sugerencia es la propia |
| RF-2.E1 | edge | regla sin `hint` | se ejecuta `check` | se usa la sugerencia por defecto del tipo |
| RF-2.F1 | failure | `hint` que no es texto | se ejecuta `check` | exit 2 con la ruta del campo |
| RF-2.S | n/a — igual que RF-1: texto de salida sin permisos | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | regla con `adr: "ADR-12"` y un hallazgo | `check --format json` | el hallazgo trae `adr: "ADR-12"`; en texto aparece `Decisión: ADR-12` |
| RF-3.E1 | edge | regla sin `adr` | `check --format json` | el hallazgo no tiene la clave `adr` ni línea `Decisión` en texto |
| RF-3.F1 | failure | `adr` vacío | se ejecuta `check` | exit 2 con la ruta del campo |
| RF-3.S1 | security | `adr` con caracteres de control o saltos de línea | `check` en texto y JSON | el texto lo escapa y el JSON sigue válido |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | `folders: ["src/features/*"]`, `require: ["index.ts"]` y la carpeta `src/features/a` sin `index.ts` | se ejecuta `check` | hallazgo en `src/features/a`, línea 1 |
| RF-4.E1 | edge | dos entradas faltantes en la misma carpeta | se ejecuta `check` | dos hallazgos, uno por entrada, ordenados por regla y mensaje |
| RF-4.E2 | edge | ninguna carpeta coincide con `folders` | se ejecuta `check` | exit 0 sin hallazgos |
| RF-4.F1 | failure | Git falla al listar los archivos | se ejecuta `check` | exit 2 con el error de Git y sin resultado parcial |
| RF-4.S | n/a — evalúa nombres de rutas que ya lista Git; no abre ni lee contenido | | | |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | `require: ["components/"]` y la carpeta tiene `components/x.ts` | se ejecuta `check` | no hay hallazgo |
| RF-5.E1 | edge | `require: ["Index.ts"]` y la carpeta tiene `index.ts` | se ejecuta `check` | hallazgo: distingue mayúsculas |
| RF-5.F1 | failure | `require: ["components/"]` y `components` es un archivo | se ejecuta `check` | hallazgo: no es una subcarpeta |
| RF-5.S | n/a — comparación de nombres sin permisos | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | `exclude: ["src/features/legacy"]` y esa carpeta incumple | se ejecuta `check` | no se reporta |
| RF-6.E1 | edge | una carpeta vacía en el disco (sin archivos para Git) que coincide con `folders` | se ejecuta `check` | no se evalúa porque no es carpeta evaluable |
| RF-6.F1 | failure | el patrón de `folders` coincide con una carpeta ignorada por `.gitignore` | se ejecuta `check` | no se evalúa ni se reporta |
| RF-6.S | n/a — igual que RF-4 | | | |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | `from: ["src/domain/**"]`, `to: ["src/infrastructure/**"]` y un import prohibido en la línea 3 | se ejecuta `check` | hallazgo con archivo y línea 3 |
| RF-7.E1 | edge | dos imports prohibidos del mismo destino en líneas distintas | se ejecuta `check` | dos hallazgos, uno por línea |
| RF-7.F1 | failure | archivo en `from` sin ningún import | se ejecuta `check` | sin hallazgo |
| RF-7.S1 | security | un archivo cuyo texto contiene el import prohibido solo dentro de un comentario o de una cadena | se ejecuta `check` | no se reporta: no se ejecuta ni se interpreta como código |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | un `import`, un `export * from`, un `import()` y un `require()` prohibidos con texto fijo | se ejecuta `check` | cuatro hallazgos |
| RF-8.E1 | edge | `import type { X } from "..."` prohibido | se ejecuta `check` | hallazgo (cuenta) |
| RF-8.F1 | failure | `import(variable)` y `require(a + b)` | se ejecuta `check` | se ignoran, sin hallazgo ni error |
| RF-8.S | n/a — lectura de sintaxis; el riesgo de código hostil se cubre en RF-13.S1 | | | |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | `import "../infrastructure/db"` que existe como `db.ts` | se ejecuta `check` | se resuelve a `src/infrastructure/db.ts` y coincide con `to` |
| RF-9.E1 | edge | alias `@/infrastructure/db` con `paths: {"@/*": ["src/*"]}` en el tsconfig más cercano | se ejecuta `check` | se resuelve a `src/infrastructure/db` y coincide |
| RF-9.F1 | failure | alias que ningún `paths` resuelve | se ejecuta `check` | se trata como paquete por su texto; sin error |
| RF-9.S1 | security | `paths` apunta fuera del repo (`../../otro`) | se ejecuta `check` | no se lee nada fuera del repo y el destino se trata como paquete |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | `to: ["axios"]` y `import axios from "axios"` | se ejecuta `check` | hallazgo |
| RF-10.E1 | edge | `to: ["@scope/*"]` y `import x from "@scope/pkg/sub"` | se ejecuta `check` | hallazgo |
| RF-10.F1 | failure | `to: ["axios"]` y `import x from "axios-mock"` | se ejecuta `check` | sin hallazgo (no es el mismo paquete) |
| RF-10.S | n/a — comparación de texto sin permisos | | | |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | `except: ["src/domain/legacy/**"]` y un import prohibido en ese origen | se ejecuta `check` | no se reporta |
| RF-11.E1 | edge | `except` coincide con el destino | se ejecuta `check` | no se reporta |
| RF-11.F1 | failure | `except` con patrón inválido | se ejecuta `check` | exit 2 con la ruta del campo |
| RF-11.S | n/a — excepción declarada en el propio config; la exigencia de motivo llega con HU-3 | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | `from` incluye `src/**` y hay `a.ts` y `b.css` | se ejecuta `check` | solo `a.ts` se analiza |
| RF-12.E1 | edge | `.mjs` y `.cjs` con imports prohibidos | se ejecuta `check` | se reportan |
| RF-12.F1 | failure | `from` solo coincide con archivos `.md` | se ejecuta `check` | exit 0, sin error |
| RF-12.S | n/a — filtro por extensión sin permisos | | | |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | un archivo en `from` con sintaxis rota | se ejecuta `check` | hallazgo `blocker` de `parse-error` en ese archivo y las demás reglas se evalúan |
| RF-13.E1 | edge | dos reglas leen el mismo archivo roto | se ejecuta `check` | un solo hallazgo `parse-error` |
| RF-13.F1 | failure | el archivo no se puede leer del disco (permisos) | se ejecuta `check` | hallazgo `blocker` de `parse-error` con el motivo; exit 1 |
| RF-13.S1 | security | un archivo de varios megabytes o con anidación profunda | se ejecuta `check` | termina sin colgarse ni agotar memoria, con hallazgo o resultado válido |
### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | reglas nuevas con todos los campos correctos | se ejecuta `check` | se evalúan |
| RF-14.E1 | edge | tres errores a la vez (`folders` vacío, `to` ausente, clave desconocida) | se ejecuta `check` | exit 2 con los tres y su ruta; ninguna regla se evalúa |
| RF-14.F1 | failure | `require: ["a/b.ts"]` (ruta con `/` interior) | se ejecuta `check` | exit 2 con la ruta de la entrada |
| RF-14.S1 | security | `from` o `folders` con `../` o ruta absoluta | se ejecuta `check` | exit 2; no se evalúa nada fuera del repo |
### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | `import-boundaries` con `severity: warn` y un hallazgo | se ejecuta `check` | hallazgo `warn` y exit 0 |
| RF-15.E1 | edge | regla `folder-structure` sin `severity` y un hallazgo | se ejecuta `check` | `blocker` y exit 1 |
| RF-15.F1 | failure | `severity: critical` | se ejecuta `check` | exit 2 con los valores válidos |
| RF-15.S | n/a — la severidad solo clasifica; el control de rebajas llega con HU-3 | | | |

## Out of scope
- `forbidden-code` y `required-code`: HU-6. Reglas integradas: HU-5.
- Entradas de `require` con patrones glob o alternativas (solo nombres exactos); prohibir carpetas, hijos permitidos y profundidad máxima en `folder-structure`.
- Zonas con lista de permitidos o capas con orden en `import-boundaries`.
- Rebaja de severidad con motivo, `ignore`, baseline, `--changed`/`--base` (HU-3); config por paquete y presets (HU-4).
- Aviso de imports no resueltos: un alias sin resolver se trata como paquete sin avisar.

## Completion criteria
- Todos los escenarios probados y en verde; `check-scenarios.mjs` sin faltantes.
- Demo manual: en un repo de ejemplo, una regla `folder-structure` y una `import-boundaries` con `adr`; `check` reporta carpeta e import prohibido, el JSON trae `adr`, y al corregirlos el exit es 0.
- Prueba de humo de NFR-1 registrada.

## Questions and answers
1. ¿Cómo se divide HU-2? → Estructura aquí (`folder-structure`, `import-boundaries`); código en HU-6; integradas en HU-5.
2. ¿Qué analizador de código? → `typescript` como dependencia de runtime.
3. ¿Qué lenguajes? → ts, tsx, js, jsx, mjs, cjs.
4. ¿Cómo se declaran las fronteras? → Zonas con lista de prohibidos (`from` no puede importar `to`).
5. ¿Qué declara `folder-structure`? → Solo contenido obligatorio; entradas como nombres exactos.
6. ¿Mensajes? → `message`, `hint` y `adr` opcionales en todas las reglas; `adr` es campo del hallazgo.
7. ¿Qué nombra `to`? → Rutas del repo y paquetes.
8. ¿Alias? → Se leen `baseUrl` y `paths` del tsconfig; lo que no se resuelve se trata como paquete.
9. ¿Qué imports cuentan? → Estáticos, `import()` y `require()` con texto fijo, e `import type`.
10. ¿Archivo ilegible? → Hallazgo `blocker` (`parse-error`) y se sigue.
11. ¿Excepciones? → `except` por origen o destino, sin motivo obligatorio todavía.
Interpretaciones a confirmar: (a) un destino relativo que no existe en el repo se compara por su ruta normalizada sin extensión; (b) `except` exime cuando el origen o el destino coinciden; (c) `to` de paquete se compara con el texto escrito y con el nombre del paquete (`@scope/pkg`); (d) el umbral de NFR-1.

## Open questions
- Ninguna sin resolver; solo las interpretaciones a confirmar listadas arriba.

## Amendments
- AMEND-002-A (2026-11-30, aprobada por el dueño): añadir `src/infrastructure/review-hardening.test.ts` con tests para las correcciones de la revisión independiente (alias con varios destinos, `extends` en arreglo y sus errores, tsconfig ilegible, `import()` en tipo, `except` antes de analizar, barra final, directorio `..x`, `baseUrl` heredado y archivo borrado). Solo añade tests; no cambia ningún RF ni escenario existente.

## Delivery evidence
- Base 215fcff; test(red) 2608c7a (61 escenarios con test, `check-scenarios.mjs --strict` sin faltantes). Rojo ejecutado: 8 suites fallaban por módulos inexistentes (`yarn test`: 8 suites y 6 tests fallidos).
- Implementación B1..B5 en b16b509, b790a78, 5107609 y 44904f5. `yarn test`: 17 suites, 129 tests en verde (incluye los 69 de HU-1). `yarn build` sin errores. `check-frozen-tests --base 215fcff --red 2608c7a`: PASS. `check-branch-trace` sobre los archivos de este cambio: PASS (el repo completo marca los archivos previos reformateados por `lint:fix`, que no son de este cambio).
- Demo manual en un repo temporal: `folder-structure` e `import-boundaries` con `message`, `hint` y `adr` reportan carpeta faltante, import relativo, import por alias (`@/…` vía tsconfig) y paquete prohibido (`axios`); un archivo con sintaxis rota sale como `parse-error`; JSON con `adr`; con `severity: warn` el exit es 0; un config con varios errores da exit 2 con sus rutas.
- NFR-1: 2 001 archivos TypeScript con una regla `import-boundaries` y 1 000 hallazgos en 0,34 s (umbral propuesto: menos de 10 s).
- Sin ejecutar: `yarn lint` (config previa rota, diferida), `yarn install` para actualizar `yarn.lock` con `typescript` como dependencia, y la prueba de cada regla del dueño en repos reales.
- Revisión independiente (2026-11-30, un revisor de solo lectura sobre 215fcff..HEAD): sin problemas de capas ni de constitución, sin lecturas fuera del repo ni bucles infinitos. Corregido tras verificar cada hallazgo: (media) un tsconfig ilegible, un `extends` ausente o de más de 5 niveles dejaba los alias como paquetes sin avisar; ahora es un error (exit 2) y `extends` acepta arreglos; (media) `paths` con varios destinos tomaba el primero en vez de probar cada uno contra los archivos; (baja) `import("x")` en posición de tipo no se detectaba; (baja) un origen exento por `except` se analizaba igual y podía dar `parse-error`; (baja) un directorio que empieza por `..` se trataba como fuera del repo y una ruta con barra final no resolvía; (baja) archivos rastreados y borrados del disco se listaban y daban un `parse-error` por ENOENT (ya venía de 001); (baja) `pathsBase` heredado no usaba el `baseUrl` efectivo. 129 tests siguen en verde y los casos se probaron a mano en un repo temporal.
- Tests de estas correcciones añadidos con AMEND-002-A (antes sin test propio): alias con varios destinos, `extends` en arreglo y errores de tsconfig, `import()` en tipo, `except` antes de analizar, barra final, archivo borrado.
- Límites conocidos, aceptados: solo se lee `tsconfig.json` rastreado por Git (no `jsconfig.json`, `tsconfig.app.json` ni `references`); los `extends` de paquetes no se leen; la raíz del repo no es una carpeta evaluable de `folder-structure`.
