# Spec 003 — Reglas de código de devbooster check
> Status: draft · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-6 — Reglas de código: `forbidden-code` y `required-code`
Artifacts: spec+plan+tasks

## Context and goal
`check` ya comprueba nombres, estructura de carpetas y fronteras de imports. Quedan las convenciones que viven dentro del código y que hoy revisa un agente: directivas de archivo (`"use client"`), exportaciones nombradas o por defecto, `export *` en barrels, llamadas como `console.log` y accesos como `document.cookie`. Esta historia añade `forbidden-code` y `required-code` como tipos declarativos sobre el código. Decisión de origen: vault `decisions/2026-11-29 Reglas mecánicas en DevBooster, qagate como gate` (borrador). Entrevista del dueño: `specs/roadmap.md`, y las respuestas de esta spec.

## Users / actors
- Desarrollador que declara reglas y ejecuta `check` en local.
- CI o gate (qagate) y agentes revisores que consumen la salida y el código de salida.

## User stories
- H1: Como arquitecto quiero prohibir construcciones concretas (llamadas, `new`, accesos, directivas, `export *`, `export default`) en ciertas rutas para que no lleguen al repositorio.
- H2: Como arquitecto quiero exigir que ciertos archivos tengan una directiva, exports con un formato, imports o llamadas concretas para que sigan la convención del proyecto.

## Acceptance
Con un config que declara una regla `forbidden-code` y otra `required-code`, `devbooster check` reporta cada ocurrencia prohibida (archivo y línea) y cada exigencia incumplida, usa `message`, `hint` y `adr` de la regla, respeta las severidades y mantiene los códigos de salida 0, 1 y 2.

## Invariants
- INV-1: `check` nunca modifica archivos del repo.
- INV-2: El mismo repo, config y versión producen la misma salida y el mismo código de salida.
- INV-3: `check` no usa la red ni ejecuta código del proyecto evaluado; analizar un archivo no lo ejecuta.
- INV-4: Los únicos códigos de salida de `check` son 0, 1 y 2.
- INV-5: Un archivo que debía analizarse y no pudo leerse nunca cuenta como evaluado sin hallazgos.

## Functional requirements (EARS)
### forbidden-code (H1)
- RF-1: CUANDO una regla `forbidden-code` declara `include` y `forbid.call`, EL SISTEMA DEBERÁ reportar, por cada llamada en un archivo de `include` cuyo nombre coincide con alguna entrada, un hallazgo con el archivo y la línea de la llamada.
- RF-2: CUANDO una regla declara `forbid.new`, EL SISTEMA DEBERÁ reportar cada `new` cuyo nombre de clase coincide con alguna entrada, con archivo y línea.
- RF-3: CUANDO una regla declara `forbid.member`, EL SISTEMA DEBERÁ reportar cada acceso a propiedad (lectura o asignación) cuyo texto coincide con alguna entrada, con archivo y línea.
- RF-4: EL SISTEMA DEBERÁ comparar los nombres de `call`, `new` y `member` con el texto del acceso tal como está escrito, tratando `a["b"]` y `a?.b` como `a.b`, entendiendo `*` como exactamente un segmento y sin seguir alias de variables.
- RF-5: CUANDO una regla declara `forbid.directive`, EL SISTEMA DEBERÁ reportar el archivo cuyo prólogo (las primeras sentencias de cadena) contiene esa directiva, con la línea de la directiva.
- RF-6: CUANDO una regla declara `forbid.export` con `star`, EL SISTEMA DEBERÁ reportar cada `export * from` y `export * as … from`, y con `default`, cada `export default` y cada `export { … as default }`, con archivo y línea.
- RF-7: DONDE una regla declara varios tipos en `forbid`, EL SISTEMA DEBERÁ reportar cada ocurrencia de cada tipo como un hallazgo distinto.
- RF-8: EL SISTEMA DEBERÁ ignorar el texto que solo aparece dentro de comentarios o de cadenas.
### required-code (H2)
- RF-9: CUANDO una regla `required-code` declara `require.directive`, EL SISTEMA DEBERÁ reportar con línea 1 cada archivo de `include` cuyo prólogo no contiene esa directiva.
- RF-10: CUANDO una regla declara `require.exports` con una convención (`UPPER_SNAKE`, `camelCase`, `PascalCase`) o un glob de nombre, EL SISTEMA DEBERÁ reportar, en su línea, cada nombre exportado que no cumple, y no reportar nada si el archivo no exporta nada.
- RF-11: CUANDO una regla declara `require.import`, EL SISTEMA DEBERÁ reportar con línea 1, por cada módulo de la lista que el archivo no importa por ninguna forma de import, un hallazgo; el módulo se compara con el texto del import y comodines.
- RF-12: CUANDO una regla declara `require.call`, EL SISTEMA DEBERÁ reportar con línea 1, por cada nombre de la lista que el archivo no llama, un hallazgo.
- RF-13: DONDE una regla declara varias exigencias en `require`, EL SISTEMA DEBERÁ exigir todas y reportar un hallazgo por cada exigencia incumplida.
### Común (H1, H2)
- RF-14: EL SISTEMA DEBERÁ analizar solo archivos `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs` y `.cjs` que coinciden con `include` y no con `exclude`, e ignorar los demás.
- RF-15: SI un archivo que debe analizarse no puede leerse o tiene sintaxis ilegible, ENTONCES EL SISTEMA DEBERÁ reportar un hallazgo `blocker` de la regla `parse-error` una sola vez por archivo y seguir evaluando el resto.
- RF-16: SI una regla `forbidden-code` o `required-code` tiene un campo obligatorio ausente o vacío, una clave desconocida, un valor no permitido (por ejemplo `export: ["named"]`), un nombre o patrón inválido o una convención desconocida, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 y listar los errores con su ruta, sin evaluar reglas.
- RF-17: EL SISTEMA DEBERÁ aplicar a las reglas nuevas `message`, `hint`, `adr` y `severity` como a las demás (`blocker` por defecto) y terminar con código 1 solo si hay un `blocker`.

## Non-functional requirements
- NFR-1: `check` con una regla `forbidden-code` sobre 2 000 archivos TypeScript termina en menos de 10 s en la máquina de desarrollo del dueño [umbral propuesto; se mide con una prueba de humo].
- NFR-2: Los errores de config indican la ruta del campo (por ejemplo `rules[0].forbid.export[0]`).

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | `forbid.call: ["console.*"]` y `console.log(x)` en la línea 4 | se ejecuta `check` | hallazgo con archivo y línea 4 |
| RF-1.E1 | edge | dos llamadas prohibidas en la misma línea | se ejecuta `check` | dos hallazgos |
| RF-1.F1 | failure | una llamada permitida (`logger.info`) | se ejecuta `check` | sin hallazgo |
| RF-1.S | n/a — comparación de texto de código sin permisos; el código hostil se cubre en RF-8 y RF-15 | | | |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | `forbid.new: ["Date"]` y `new Date()` | se ejecuta `check` | hallazgo con archivo y línea |
| RF-2.E1 | edge | `new Date` sin paréntesis | se ejecuta `check` | hallazgo |
| RF-2.F1 | failure | `new Map()` con `forbid.new: ["Date"]` | se ejecuta `check` | sin hallazgo |
| RF-2.S | n/a — igual que RF-1 | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | `forbid.member: ["document.cookie"]` y `const c = document.cookie` | se ejecuta `check` | hallazgo |
| RF-3.E1 | edge | `document.cookie = "a=b"` (asignación) | se ejecuta `check` | hallazgo |
| RF-3.F1 | failure | `document.title` | se ejecuta `check` | sin hallazgo |
| RF-3.S | n/a — igual que RF-1 | | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | `forbid.member: ["process.env.*"]` y `process.env.KEY` | se ejecuta `check` | hallazgo |
| RF-4.E1 | edge | `document["cookie"]` y `document?.cookie` con `forbid.member: ["document.cookie"]` | se ejecuta `check` | hallazgo en ambos (se normalizan a `document.cookie`) |
| RF-4.F1 | failure | `const c = console; c.log(1)` con `forbid.call: ["console.*"]` | se ejecuta `check` | sin hallazgo: no se siguen alias |
| RF-4.S | n/a — comparación de texto sin permisos | | | |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | `forbid.directive: ["use client"]` y el archivo empieza con `"use client";` en la línea 1 | se ejecuta `check` | hallazgo en la línea 1 |
| RF-5.E1 | edge | un comentario antes de la directiva | se ejecuta `check` | hallazgo (el comentario no cuenta) |
| RF-5.F1 | failure | la misma cadena `"use client"` como sentencia tras otro código | se ejecuta `check` | sin hallazgo: no está en el prólogo |
| RF-5.S | n/a — lectura de sintaxis sin permisos | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | `forbid.export: ["star", "default"]`, `export * from "./a"` y `export default x` | se ejecuta `check` | dos hallazgos, cada uno en su línea |
| RF-6.E1 | edge | `export * as ns from "./a"` y `export { x as default }` | se ejecuta `check` | dos hallazgos |
| RF-6.F1 | failure | `export { x }` y `export const y = 1` | se ejecuta `check` | sin hallazgo |
| RF-6.S | n/a — lectura de sintaxis sin permisos | | | |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | `forbid` con `call` y `new` y una ocurrencia de cada una | se ejecuta `check` | dos hallazgos |
| RF-7.E1 | edge | la misma ocurrencia cumple un `call` y un `member` declarados (`console.log(1)` con `console.*` en ambos) | se ejecuta `check` | un hallazgo por tipo coincidente |
| RF-7.F1 | failure | ninguna ocurrencia | se ejecuta `check` | exit 0 sin hallazgos |
| RF-7.S | n/a — agrupación de resultados sin permisos | | | |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | `console.log` dentro de un comentario | se ejecuta `check` | sin hallazgo |
| RF-8.E1 | edge | `console.log` dentro de una cadena o plantilla | se ejecuta `check` | sin hallazgo |
| RF-8.F1 | failure | `console.log` dentro de una expresión de plantilla `${console.log(1)}` | se ejecuta `check` | hallazgo (es código) |
| RF-8.S1 | security | un archivo que parece contener código peligroso (`eval(...)` en una cadena) | se ejecuta `check` | no se ejecuta ni se interpreta; solo se lee |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | `require.directive: "use client"` y un archivo sin ella | se ejecuta `check` | hallazgo línea 1 |
| RF-9.E1 | edge | el archivo tiene `'use client'` con comillas simples | se ejecuta `check` | cumple |
| RF-9.F1 | failure | `"use server"` en lugar de la exigida | se ejecuta `check` | hallazgo línea 1 |
| RF-9.S | n/a — comprobación de presencia sin permisos | | | |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | `require.exports: "UPPER_SNAKE"` y `export const maxSize = 1` | se ejecuta `check` | hallazgo en su línea |
| RF-10.E1 | edge | un archivo sin exports | se ejecuta `check` | sin hallazgo |
| RF-10.F1 | failure | `export default x` con `require.exports: "UPPER_SNAKE"` | se ejecuta `check` | hallazgo: el nombre `default` no cumple |
| RF-10.S | n/a — comprobación de nombres sin permisos | | | |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | `require.import: ["@/lib/http"]` y un archivo que no lo importa | se ejecuta `check` | hallazgo línea 1 |
| RF-11.E1 | edge | el archivo lo importa con `require("@/lib/http")` o `import()` | se ejecuta `check` | cumple |
| RF-11.F1 | failure | importa `@/lib/http-mock` | se ejecuta `check` | hallazgo (no coincide) |
| RF-11.S | n/a — comparación de texto de import sin permisos | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | `require.call: ["registerPlugin"]` y un archivo sin esa llamada | se ejecuta `check` | hallazgo línea 1 |
| RF-12.E1 | edge | la llamada es `app.registerPlugin(x)` con entrada `app.registerPlugin` | se ejecuta `check` | cumple |
| RF-12.F1 | failure | el nombre aparece solo en un comentario | se ejecuta `check` | hallazgo (no cuenta) |
| RF-12.S | n/a — comprobación de presencia sin permisos | | | |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | `require` con directiva y llamada, el archivo cumple ambas | se ejecuta `check` | sin hallazgo |
| RF-13.E1 | edge | el archivo incumple las dos | se ejecuta `check` | dos hallazgos |
| RF-13.F1 | failure | el archivo cumple solo una | se ejecuta `check` | un hallazgo de la incumplida |
| RF-13.S | n/a — combinación de resultados sin permisos | | | |
### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | `include: ["src/**"]` con `a.ts` y `b.css` | se ejecuta `check` | solo `a.ts` se analiza |
| RF-14.E1 | edge | `exclude: ["**/*.test.ts"]` y un test con una llamada prohibida | se ejecuta `check` | no se reporta |
| RF-14.F1 | failure | `include` solo coincide con `.md` | se ejecuta `check` | exit 0 sin error |
| RF-14.S | n/a — filtro de rutas sin permisos | | | |
### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | un archivo con sintaxis rota y una regla que lo lee | se ejecuta `check` | hallazgo `blocker` `parse-error` y se sigue |
| RF-15.E1 | edge | dos reglas leen el mismo archivo roto | se ejecuta `check` | un solo `parse-error` |
| RF-15.F1 | failure | el archivo no se puede leer del disco | se ejecuta `check` | `parse-error` con el motivo; exit 1 |
| RF-15.S1 | security | archivo mayor al límite de análisis o con anidación extrema | se ejecuta `check` | termina sin colgarse, con `parse-error` o resultado válido |
### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | reglas nuevas con todos los campos válidos | se ejecuta `check` | se evalúan |
| RF-16.E1 | edge | tres errores a la vez (`forbid` vacío, `export: ["named"]`, convención `snake`) | se ejecuta `check` | exit 2 con los tres y su ruta; ninguna regla se evalúa |
| RF-16.F1 | failure | `require` ausente en una regla `required-code` | se ejecuta `check` | exit 2 con la ruta del campo |
| RF-16.S1 | security | `include` o un nombre con `../`, ruta absoluta o caracteres de control | se ejecuta `check` | exit 2; no se evalúa nada fuera del repo |
### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | regla con `severity: warn`, `message`, `hint` y `adr` y una ocurrencia | se ejecuta `check` | hallazgo `warn` con esos textos y exit 0 |
| RF-17.E1 | edge | regla sin `severity` | se ejecuta `check` | `blocker` y exit 1 |
| RF-17.F1 | failure | `severity: critical` | se ejecuta `check` | exit 2 con los valores válidos |
| RF-17.S | n/a — la severidad solo clasifica; el control de rebajas llega con HU-3 | | | |

## Out of scope
- Reglas integradas (`workspace-deps`, `env-manifest`): HU-5. Rebajas con motivo, `ignore` y `--base`: HU-3. Config por paquete y presets: HU-4.
- Seguir alias de variables, resolver nombres importados con otro nombre, expresiones regulares en nombres, y directivas de función.
- Exigir imports resueltos (alias y rutas): solo se compara el texto del import.
- `module.exports` y `exports.default` de CommonJS en `forbid.export`.

## Completion criteria
- Todos los escenarios probados y en verde; `check-scenarios.mjs` sin faltantes.
- Demo manual: un repo de ejemplo con una regla `forbidden-code` (`console.*`, `export default`, `"use client"`) y una `required-code` (directiva y exports en MAYÚSCULAS); `check` reporta cada ocurrencia, el JSON trae `adr`, y al corregirlos el exit es 0.
- Prueba de humo de NFR-1 registrada.

## Questions and answers
1. ¿Cómo se declara lo prohibido? → Un mapa por tipo en una regla (`forbid: { call, new, member, directive, export }`).
2. ¿Cómo se comparan los nombres? → Por el texto escrito con comodines; sin seguir alias de variables.
3. ¿Dónde cuenta una directiva? → Solo en el prólogo del archivo; aplica a prohibir y a exigir.
4. ¿Qué se exige a los exports? → Todos deben cumplir la convención o glob.
5. ¿Cómo se combinan varias exigencias? → Todas deben cumplirse; un hallazgo por cada incumplida.
6. ¿Cómo se compara un import exigido? → Por el texto del import, con comodines, sin resolver.
7. ¿Qué cuenta como `default`? → `export default` y `export { x as default }`; `star` cubre `export *` y `export * as`.
8. ¿Cómo se escribe el patrón de un export? → Convención cerrada (`UPPER_SNAKE`, `camelCase`, `PascalCase`) o glob de nombre; sin regex.
9. Heredado de la entrevista: lenguajes ts, tsx, js, jsx, mjs, cjs; `message`, `hint` y `adr` opcionales; `typescript` como analizador.
Interpretaciones a confirmar: (a) un acceso a propiedad coincide con `member` por su texto completo y también por cualquier tramo inicial que sea un acceso (en `a.b.c` coinciden `a.b.c` y `a.b`); (b) `*` cubre exactamente un segmento (`console.*` no coincide con `console.log.bind`); (c) un archivo sin exports cumple `require.exports`; (d) `export default` cuenta como un nombre exportado `default`; (e) las convenciones son `UPPER_SNAKE` (mayúsculas, dígitos y guiones bajos), `camelCase` (empieza en minúscula, sin guiones bajos) y `PascalCase` (empieza en mayúscula, sin guiones bajos); (f) el umbral de NFR-1.

## Open questions
- Ninguna sin resolver; solo las interpretaciones a confirmar listadas arriba.

## Amendments
- AMEND-003-A (2026-11-30, aprobada por el dueño): añadir `src/infrastructure/code-review-hardening.test.ts` con tests para las correcciones de la revisión independiente (nombres con `*` parcial, importes exigidos como texto con comodines y sin negaciones, llamadas con plantilla etiquetada, `import.meta`, directivas con escapes y cadenas de acceso largas). Solo añade tests; no cambia ningún RF ni escenario existente.

## Delivery evidence
- Base e901100; test(red) 5650984 (68 escenarios con test, `check-scenarios.mjs --strict` sin faltantes). Rojo ejecutado: 4 suites y 8 tests fallaban antes de la implementación.
- Implementación B1..B5 en d2800fb, 16324a2, 59e2bf2 y 5acf911. `yarn test`: 22 suites, 207 tests en verde (incluye los de HU-1 y HU-2). `yarn build` sin errores. `check-frozen-tests --base e901100 --red 5650984`: PASS. `check-branch-trace` sobre los archivos de este cambio: PASS.
- Demo manual en un repo temporal: `forbidden-code` (`console.*`, `eval`, `new Date`, `document.cookie`, `export *` y `export default`) y `required-code` (directiva, exports `UPPER_SNAKE`, llamada) reportan cada ocurrencia con línea y `adr`; con la regla de HU-2 conviviendo el exit es 1.
- NFR-1: 2 000 archivos TypeScript con una regla `forbidden-code` y 6 000 hallazgos en 0,45 s (umbral propuesto: menos de 10 s).
- Un formateo con Prettier tocó por error cinco archivos de test congelados; se restauraron antes de commitear (`git restore` de esos cinco archivos) y `check-frozen-tests` pasa.
- Sin ejecutar: `yarn lint` (config previa rota, diferida), `yarn install` para `yarn.lock` (`typescript`) y la prueba de cada regla del dueño en repos reales.
- Revisión independiente (2026-11-30, un revisor de solo lectura sobre e901100..HEAD, con pruebas contra `dist/`): sin violaciones de capas, sin ejecución de código y sin regresiones de HU-1/HU-2. Corregido tras verificar cada hallazgo: (media) un nombre con `*` parcial (`con*`) pasaba la validación pero nunca coincidía, así que `forbid` no detectaba nada sin avisar; ahora es un error de config (cada segmento es un identificador o `*` solo); (media) `require.import` coincidía con `picomatch` y fallaba con `./*`, con negaciones (`!react`) y con patrones enormes; ahora se compara como texto con comodines propio (lineal, sin excepciones) y se rechazan las negaciones; (media) las llamadas con plantilla etiquetada (`console.log`x``) y `import.meta.env.KEY` no se detectaban; (baja) una directiva con escapes (`"use\x20client"`) se comparaba por su valor interpretado; ahora por su texto escrito; (baja) las cadenas de acceso largas se recalculaban de forma cuadrática; ahora hay memoización. 207 tests siguen en verde y los casos se probaron a mano.
- Tests de estas correcciones añadidos con AMEND-003-A (antes sin test propio).
- Límites conocidos, aceptados: los exports de tipo (`export interface`, `export type`) cuentan como nombres en `require.exports` (decisión D6 del plan); `export =` no genera hecho de export; los exports dentro de `export namespace` no se miran; una cadena de más de unos 2 000 accesos termina como `parse-error` por desbordamiento de pila; `window.console.log` no coincide con `console.*` porque se compara el texto escrito.
