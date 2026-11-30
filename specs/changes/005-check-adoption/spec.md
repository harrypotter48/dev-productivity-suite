# Spec 005 — Adopción de devbooster check en proyectos existentes
> Status: draft · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-3 — Adopción: rebaja con `reason`, `ignore` con motivo, aviso de `warn` listas, `--changed` y `--base`
Artifacts: spec+plan+tasks

## Context and goal
Hoy un proyecto con deuda vieja no puede adoptar `check`: o bloquea todo o hay que apagar reglas. Esta historia permite adoptarlo sin silencios: bajar una regla de severidad exige un motivo visible, ocultar hallazgos de ciertos archivos exige un motivo, `check` avisa de las reglas ya limpias que pueden volver a bloquear, y `--changed` y `--base` limitan lo que se reporta o lo que bloquea a lo que cambió. Decisión de origen: vault `decisions/2026-11-29 Reglas mecánicas en DevBooster, qagate como gate` (borrador), puntos de severidad, adopción y `--base`. Entrevista del dueño: respuestas en Questions and answers.

## Users / actors
- Desarrollador o equipo que adopta `check` en un repo con deuda.
- CI o gate (qagate) que quiere bloquear solo lo nuevo y ver el resto.

## User stories
- H1: Como equipo quiero bajar una regla a `warn` o `info` dejando un motivo visible para adoptarla sin bloquear, y que `check` me diga cuándo puedo volver a subirla.
- H2: Como equipo quiero excluir archivos concretos de una regla con un motivo para no apagar la regla entera.
- H3: Como desarrollador quiero ver solo lo que cambié (`--changed`) o que solo bloquee lo que introduje (`--base`) para no pagar deuda ajena.

## Acceptance
Con una regla rebajada con `reason`, un `ignore` con motivo y `--base main`, `devbooster check` imprime los avisos de la rebaja y del `ignore`, marca cada hallazgo como introducido o preexistente, termina con 1 solo si hay un `blocker` introducido, y rechaza con exit 2 una rebaja o un `ignore` sin motivo.

## Invariants
- INV-1: `check` nunca modifica archivos del repo.
- INV-2: El mismo repo, config, versión y fecha producen la misma salida y el mismo código de salida; la fecha solo interviene en el aviso `expired`.
- INV-3: `check` no usa la red ni ejecuta código del proyecto evaluado.
- INV-4: Los únicos códigos de salida de `check` son 0, 1 y 2.
- INV-5: Una rebaja, un `ignore` o un hallazgo preexistente nunca se oculta en silencio: toda rebaja e `ignore` produce un aviso en cada ejecución.
- INV-6: Los avisos y errores nuevos no incluyen valores secretos ni texto de archivos.

## Functional requirements (EARS)
### Rebaja de severidad y avisos (H1)
- RF-1: SI una regla declara una `severity` menor que `blocker` y no declara `reason` de texto no vacío, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando la ruta `rules[n].reason`, sin evaluar reglas.
- RF-2: SI una regla declara `reason` sin una `severity` menor que `blocker`, o `until` sin `reason`, o un `until` que no es una fecha válida `AAAA-MM-DD`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el campo, sin evaluar reglas.
- RF-3: CUANDO una regla está rebajada con `reason`, EL SISTEMA DEBERÁ evaluar la regla con la severidad rebajada y emitir en cada ejecución un aviso `downgrade` con la regla, la severidad original y la nueva, el motivo y el `until` si existe.
- RF-4: SI el `until` de una regla rebajada es anterior a la fecha de hoy, ENTONCES EL SISTEMA DEBERÁ mantener la rebaja y emitir además un aviso `expired`, sin cambiar los conteos ni el código de salida.
- RF-5: CUANDO una regla rebajada no produce ningún hallazgo (antes de aplicar `--changed` y después de aplicar sus `ignore`), EL SISTEMA DEBERÁ emitir un aviso `ready-to-raise` con la regla.
### ignore con motivo (H2)
- RF-6: CUANDO una regla declara `ignore` con `files` y `reason`, EL SISTEMA DEBERÁ ocultar los hallazgos de esa regla cuyo archivo coincide con alguno de los patrones de `files`, y no contarlos en el resumen ni en el código de salida.
- RF-7: EL SISTEMA DEBERÁ emitir, por cada `ignore` que oculta hallazgos, un aviso `ignore` con la regla, el motivo y la cantidad ocultada, y por cada `ignore` que no oculta ninguno un aviso `ignore-unused` con la regla y el motivo.
- RF-8: SI un `ignore` no tiene `files` o `reason` de texto no vacío, tiene una clave desconocida o un patrón inválido, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando la ruta del campo, sin evaluar reglas.
### Salida de avisos (H1, H2)
- RF-9: CUANDO hay avisos, EL SISTEMA DEBERÁ imprimir en texto un bloque `Avisos` antes del resumen y en JSON un campo `notices` con `kind`, `rule`, `message` y, según el aviso, `reason`, `until` y `count`; sin avisos no deberá imprimir ni el bloque ni el campo, y los avisos no deberán cambiar los conteos ni el código de salida.
### --changed (H3)
- RF-10: CUANDO se indica `--changed`, EL SISTEMA DEBERÁ evaluar todas las reglas sobre el repo completo y reportar solo los hallazgos cuyo archivo cambió respecto de `HEAD` (cambios sin commit, preparados y archivos nuevos), contando como cambiada una carpeta si cambió algún archivo bajo ella.
- RF-11: CUANDO se indica `--changed`, EL SISTEMA DEBERÁ calcular los avisos con el resultado completo, antes de filtrar por archivos cambiados.
### --base (H3)
- RF-12: CUANDO se indica `--base <ref>`, EL SISTEMA DEBERÁ añadir `introduced` (verdadero o falso) a cada hallazgo en el JSON y marcar en texto los no introducidos como `(preexistente)`.
- RF-13: EL SISTEMA DEBERÁ considerar introducido un hallazgo con línea propia si esa línea está entre las añadidas o modificadas por el cambio desde el ancestro común de `<ref>` y `HEAD` más los cambios sin commit, y un hallazgo sin línea propia (de archivo o de carpeta) si el archivo se añadió o modificó, o si cambió algún archivo bajo la carpeta.
- RF-14: EL SISTEMA DEBERÁ considerar introducidas todas las líneas de un archivo nuevo o sin seguimiento.
- RF-15: CUANDO se indica `--base <ref>`, EL SISTEMA DEBERÁ terminar con código 1 solo si existe un `blocker` introducido, imprimir también los hallazgos no introducidos y separar en el resumen los introducidos de los preexistentes.
- RF-16: SI `<ref>` no existe o Git no puede calcular el cambio, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando la causa, sin evaluar reglas.
### Compatibilidad (H1, H2, H3)
- RF-17: SI no hay rebajas, `ignore` ni las opciones `--changed` y `--base`, ENTONCES EL SISTEMA DEBERÁ producir la misma salida y el mismo código de salida que antes de este cambio, sin los campos nuevos.

## Non-functional requirements
- NFR-1: `check --base <ref>` sobre un repo de 2 000 archivos TypeScript termina en menos de 10 s en la máquina de desarrollo del dueño [umbral propuesto; se mide con una prueba de humo].
- NFR-2: Los errores de config indican la ruta del campo (por ejemplo `rules[1].ignore[0].reason`).

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | una regla con `severity: warn` y sin `reason` | se ejecuta `check` | exit 2 con `rules[0].reason` |
| RF-1.E1 | edge | `severity: info` con `reason: "   "` (solo espacios) | se ejecuta `check` | exit 2: motivo vacío |
| RF-1.F1 | failure | `severity: blocker` explícito sin `reason` | se ejecuta `check` | no es una rebaja; se evalúa |
| RF-1.S | n/a — validación de config sin permisos | | | |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | `reason` presente con `severity` por defecto | se ejecuta `check` | exit 2 con `rules[0].reason` |
| RF-2.E1 | edge | `until` sin `reason` | se ejecuta `check` | exit 2 con `rules[0].until` |
| RF-2.F1 | failure | `until: "2026-13-40"` y `until: "mañana"` | se ejecuta `check` | exit 2 con `rules[0].until` en cada caso |
| RF-2.S | n/a — validación de config sin permisos | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | `severity: warn`, `reason: "migración"` y un hallazgo | se ejecuta `check` | hallazgo `warn`, aviso `downgrade` con `blocker→warn` y el motivo, exit 0 |
| RF-3.E1 | edge | dos ejecuciones consecutivas sin cambios | se ejecuta `check` dos veces | el aviso aparece en ambas |
| RF-3.F1 | failure | rebaja a `info` con `until` válido | se ejecuta `check` | el aviso incluye `until` y `info` |
| RF-3.S1 | security | `reason` con caracteres de control o saltos de línea | `check` en texto y JSON | el texto lo escapa y el JSON sigue válido |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | `until` anterior a hoy | se ejecuta `check` | avisos `downgrade` y `expired`; la severidad sigue rebajada |
| RF-4.E1 | edge | `until` igual a hoy | se ejecuta `check` | sin aviso `expired` |
| RF-4.F1 | failure | `until` vencido y hallazgos `blocker` en otra regla | se ejecuta `check` | el exit lo decide solo el `blocker` real, no el aviso |
| RF-4.S | n/a — comparación de fechas sin permisos | | | |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | regla `warn` rebajada sin hallazgos | se ejecuta `check` | aviso `ready-to-raise` |
| RF-5.E1 | edge | todos sus hallazgos quedan ocultos por `ignore` | se ejecuta `check` | aviso `ready-to-raise` |
| RF-5.F1 | failure | regla rebajada con hallazgos | se ejecuta `check` | sin aviso `ready-to-raise` |
| RF-5.S | n/a — decisión sobre conteos sin permisos | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | `ignore: [{files: ["src/legacy/**"], reason: "migración"}]` y un hallazgo en `src/legacy/a.ts` | se ejecuta `check` | el hallazgo no se reporta |
| RF-6.E1 | edge | un hallazgo de la misma regla fuera de `src/legacy` | se ejecuta `check` | se reporta |
| RF-6.F1 | failure | el `ignore` es de otra regla | se ejecuta `check` | no oculta el hallazgo de esta |
| RF-6.S1 | security | un `ignore` con `files: ["**"]` sobre una regla bloqueante | se ejecuta `check` | oculta todo pero emite el aviso `ignore` con el conteo (no es silencioso) |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | un `ignore` que oculta 3 hallazgos | se ejecuta `check` | aviso `ignore` con `count: 3` y el motivo |
| RF-7.E1 | edge | un `ignore` que no oculta ninguno | se ejecuta `check` | aviso `ignore-unused` con el motivo |
| RF-7.F1 | failure | dos `ignore` en la misma regla, uno usado y otro no | se ejecuta `check` | un aviso `ignore` y uno `ignore-unused` |
| RF-7.S | n/a — emisión de avisos sin permisos; el texto sin valores se cubre en RF-3.S1 | | | |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | `ignore` sin `reason` | se ejecuta `check` | exit 2 con `rules[0].ignore[0].reason` |
| RF-8.E1 | edge | `ignore` con `files: []` y una clave `extra` | se ejecuta `check` | exit 2 con ambas rutas |
| RF-8.F1 | failure | `ignore` con `reason: ""` | se ejecuta `check` | exit 2 |
| RF-8.S1 | security | `files: ["../x/**"]` o una ruta absoluta | se ejecuta `check` | exit 2; no se evalúa nada fuera del repo |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | una rebaja y un `ignore` | formato texto | bloque `Avisos` antes de `Resumen` con ambos |
| RF-9.E1 | edge | `--format json` con avisos | se ejecuta `check` | `notices` con `kind`, `rule`, `message` y los campos del aviso |
| RF-9.F1 | failure | sin avisos | texto y JSON | no hay bloque `Avisos` ni campo `notices` |
| RF-9.S1 | security | un aviso con motivo hostil | `check` en texto y JSON | el texto escapa y el JSON es válido |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | hallazgos en `a.ts` (modificado) y `b.ts` (sin cambios) | `check --changed` | solo el de `a.ts` |
| RF-10.E1 | edge | un archivo nuevo sin seguimiento con hallazgos y una carpeta con un archivo cambiado | `check --changed` | se reportan el del archivo nuevo y el de la carpeta |
| RF-10.F1 | failure | sin cambios respecto de `HEAD` | `check --changed` | exit 0 sin hallazgos |
| RF-10.S | n/a — filtrado de resultados sin permisos | | | |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | regla rebajada con hallazgos solo en archivos sin cambios | `check --changed` | sin hallazgos y sin aviso `ready-to-raise` (tenía hallazgos) |
| RF-11.E1 | edge | regla rebajada sin ningún hallazgo | `check --changed` | aviso `ready-to-raise` |
| RF-11.F1 | failure | `ignore` que oculta hallazgos en archivos sin cambios | `check --changed` | el aviso `ignore` cuenta todos los ocultados |
| RF-11.S | n/a — cálculo de avisos sin permisos | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | un hallazgo en una línea modificada | `check --base main --format json` | `introduced: true` |
| RF-12.E1 | edge | un hallazgo preexistente | `check --base main` en texto | marcado `(preexistente)` |
| RF-12.F1 | failure | `--format json` sin `--base` | se ejecuta `check` | ningún hallazgo trae `introduced` |
| RF-12.S | n/a — marcado de resultados sin permisos | | | |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | un import prohibido en una línea añadida | `--base` | introducido |
| RF-13.E1 | edge | un hallazgo de carpeta y un archivo nuevo dentro de ella | `--base` | introducido |
| RF-13.F1 | failure | un import prohibido en una línea que no cambió, en un archivo modificado | `--base` | no introducido |
| RF-13.S | n/a — cálculo sobre un diff ya producido por Git; sin permisos | | | |
### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | un archivo nuevo sin seguimiento con hallazgos | `--base` | todos introducidos |
| RF-14.E1 | edge | un archivo nuevo preparado (`git add`) y no confirmado | `--base` | todos introducidos |
| RF-14.F1 | failure | un archivo borrado | `--base` | sin hallazgos para él |
| RF-14.S | n/a — igual que RF-13 | | | |
### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | un `blocker` introducido y otro preexistente | `--base` | exit 1; se imprimen ambos |
| RF-15.E1 | edge | solo `blocker` preexistentes | `--base` | exit 0; se imprimen y el resumen los separa |
| RF-15.F1 | failure | un `warn` introducido y un `blocker` preexistente | `--base` | exit 0 |
| RF-15.S | n/a — decisión de exit sin permisos | | | |
### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | `--base no-existe` | se ejecuta `check` | exit 2 con la causa |
| RF-16.E1 | edge | `--base HEAD` | se ejecuta `check` | solo cuentan los cambios sin commit |
| RF-16.F1 | failure | Git falla al calcular el diff | se ejecuta `check` | exit 2 sin resultado parcial |
| RF-16.S1 | security | `--base` con texto que parece una opción de Git (`--output=x`) | se ejecuta `check` | exit 2; no se pasa a Git como opción |
### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | un config de HU-1 a HU-5 sin rebajas ni `ignore` | se ejecuta `check` | salida y exit idénticos a los anteriores |
| RF-17.E1 | edge | `--format json` sin hallazgos | se ejecuta `check` | `{schema, findings: [], summary}` sin `notices` |
| RF-17.F1 | failure | una regla con `severity: warn` sin `reason` heredada de una versión anterior | se ejecuta `check` | exit 2 (cambio de contrato documentado) |
| RF-17.S | n/a — compatibilidad de salida sin permisos | | | |

## Out of scope
- Archivo de baseline y el comando que lo escribe: se difiere (tarjeta de backlog); `--base` cubre la adopción gradual.
- Comentarios `devbooster-ignore` en el código.
- Un `--strict` que haga bloquear lo preexistente; locked presets (BP-39); config por paquete y presets (HU-4).
- Rebajar o ignorar `parse-error`: no es una regla del config.

## Completion criteria
- Todos los escenarios probados y en verde; `check-scenarios.mjs` sin faltantes.
- Demo manual: un repo con deuda vieja y un cambio nuevo; una regla rebajada con motivo y un `ignore`; `check` imprime avisos, `--base main` marca introducido o preexistente y solo bloquea lo nuevo, `--changed` filtra por archivo.
- Prueba de humo de NFR-1 registrada.

## Questions and answers
1. ¿Qué hace `until`? → Solo informa: la rebaja sigue vigente y, vencida, se añade un aviso `expired`; nunca cambia el exit.
2. ¿Cómo se muestran los avisos? → Bloque `Avisos` en texto y campo `notices` en JSON; no son hallazgos ni cambian conteos ni exit.
3. ¿Dónde y cómo se declara `ignore`? → En el config, por regla: `ignore: [{ files, reason }]` con motivo obligatorio.
4. ¿Se incluye baseline? → No: se difiere; `--base` cubre la adopción gradual y `check` no escribe archivos.
5. ¿Qué hace `--changed`? → Evalúa todo el repo y reporta solo los hallazgos de archivos cambiados respecto de `HEAD`.
6. ¿Qué es "introducido"? → Por línea para hallazgos con línea propia, por archivo (o carpeta) para los que no la tienen.
7. ¿Qué pasa con lo no introducido? → Se muestra marcado y no bloquea; el resumen los separa.
8. ¿Cómo se reflejan los `ignore`? → Aviso con conteo y motivo; uno que no oculta nada, aviso `ignore-unused`.
Interpretaciones a confirmar: (a) `until` se compara con la fecha local de hoy y por eso la salida depende de la fecha solo en el aviso `expired`; (b) un `reason` sin rebaja es un error de config; (c) `parse-error` no se puede rebajar ni ignorar; (d) los avisos salen ordenados por regla (orden del config) y luego por tipo; (e) un archivo renombrado cuenta como cambiado por su nombre nuevo y uno borrado no genera hallazgos; (f) `--changed` y `--base` pueden combinarse (primero se marca `introduced`, luego se filtra); (g) el umbral de NFR-1; (h) el cambio de RF-17.F1 es de contrato: las configs que hoy usan `severity: warn` sin `reason` pasan a exit 2.

## Open questions
- Ninguna sin resolver; solo las interpretaciones a confirmar listadas arriba.

## Amendments
- AMEND-005-A (2026-11-30, aprobada por el dueño): (1) corregir dos tests defectuosos del rojo, errores míos: `adoption.test.ts` declara el helper `run` con arrays mutables y RF-3.E1 le pasa una tupla `readonly` (ahora acepta `readonly`), y `run-check.adoption.test.ts` RF-15.F1 monta las dos reglas sobre ambos archivos (ahora cada una evalúa solo su archivo); (2) añadir `src/infrastructure/adoption-review-hardening.test.ts` con tests para las correcciones de la revisión independiente (id `parse-error` reservado, `ready-to-raise` con ejecuciones incompletas, cambio solo de permisos, nombres con comillas, línea de código que empieza por `++ `, `diff.noprefix` y `--no-textconv`). No cambia ningún RF ni escenario.

## Delivery evidence
- Base e027372; test(red) 5b96012 (68 escenarios con test, `check-scenarios.mjs --strict` sin faltantes). Rojo ejecutado: 6 suites fallaban antes de la implementación.
- Implementación B1..B4 en 40b4d4f, 7d7ffec y 7fc3cde. `yarn test`: 382 tests, 380 en verde y 2 fallidos más una suite que no compila, todos por dos defectos de los propios tests del rojo (ver abajo). `yarn build` sin errores. `check-frozen-tests --base e027372 --red 5b96012`: PASS. `check-branch-trace` sobre los archivos de este cambio: PASS.
- **Dos tests defectuosos del rojo (error mío, requieren enmienda):** (1) `src/application/queries/adoption.test.ts`: el helper `run` declara `Rule[]` y `Finding[]` y RF-3.E1 le pasa una tupla `readonly`; TypeScript rechaza la suite entera, así que sus 16 tests no corren. (2) `src/application/queries/run-check.adoption.test.ts` RF-15.F1: las reglas `warned` y `hard` evalúan ambos archivos, de modo que el `blocker` de `hard` en el archivo nuevo también es introducido y el exit es 1. Verificados con copias temporales corregidas (borradas después): 16 de 16 y 13 de 13 en verde.
- Demo manual en un repo temporal con deuda vieja y un cambio nuevo: `ignore` con motivo, regla rebajada con `until` vencido y `--base main` marcan lo introducido, imprimen los avisos (`ignore`, `downgrade`, `expired`, `ready-to-raise`) y separan introducidos de preexistentes; `severity: warn` sin `reason` da exit 2.
- NFR-1: `check --base main` sobre 2 000 archivos TypeScript con 50 cambiados en 0,57 s (umbral propuesto: menos de 10 s).
- Sin ejecutar: `yarn lint` (config previa rota, diferida).
- Revisión independiente (2026-11-30, un revisor de solo lectura sobre e027372..HEAD, con pruebas contra `dist/` en repos Git temporales; no encontró inyección por `--base`: `--output=x`, `HEAD:f`, `@{u}` y `refs/heads/*` terminan en exit 2). Corregido tras verificar cada hallazgo: (media) una regla con `id: parse-error` y un `ignore` ocultaba los `parse-error` reales y daba exit 0; ahora `parse-error` es un id reservado (exit 2); (media) `ready-to-raise` aparecía aunque hubiera archivos sin analizar; ahora no se emite si la ejecución tiene algún `parse-error`; (media/baja) el parseo del diff de Git se rehizo: usa `git diff --raw -z` para los nombres exactos y lee del patch solo las cabeceras `diff --git` y `@@`, con `--no-textconv`, `--no-ext-diff` y prefijos fijos, de modo que un cambio solo de permisos ya no marca el archivo como introducido, y dejaron de importar las comillas en el nombre, los prefijos configurados por el usuario y una línea de código que empieza por `++ `; (baja) `--no-textconv` evita ejecutar un convertidor configurado por el usuario (INV-3). 381 tests siguen en verde (más los dos defectuosos del rojo) y los casos se probaron a mano.
- **Decisión pendiente del dueño (media):** un archivo borrado (o un cambio en un archivo del que depende otro) no hace "introducido" un hallazgo de carpeta o de archivo: por ejemplo, `git rm src/features/a/index.ts` deja el hallazgo "le falta index.ts" como preexistente y `--base` no bloquea esa regresión. Arreglarlo exige que el puerto de cambios incluya las rutas borradas, lo que contradice el test RF-14.F1 del rojo ("un archivo borrado no está en el resultado") y la interpretación (e); requiere una enmienda de tests y tu decisión. Mientras tanto queda como límite conocido.
- Tests de estas correcciones añadidos con AMEND-005-A (antes sin test propio).
