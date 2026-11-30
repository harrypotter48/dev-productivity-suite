# Spec 006 — Monorepo, presets y comandos de descubrimiento de devbooster check
> Status: draft · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-4 — Monorepo y presets: config por paquete, `extends`, `devbooster config`, `list rules`, `explain`, `test-rules`
Artifacts: spec+plan+tasks

## Context and goal
`check` hoy lee un solo `.devbooster/config.yaml` en la raíz. Un monorepo tiene paquetes con estructuras distintas (un NestJS no se parece a un Next), así que cada paquete necesita sus reglas, y los proyectos del mismo tipo deberían compartir un preset en lugar de copiar un config. Además faltan formas de ver qué reglas rigen y de probarlas. Esta historia añade configs por paquete con capas, `extends` con presets (integrados y locales), la versión fijada en la raíz y los comandos `config`, `list rules`, `explain` y `test-rules`. Decisión de origen: vault `decisions/2026-11-29 Reglas mecánicas en DevBooster, qagate como gate` (borrador), puntos de monorepo y presets, y comandos. Entrevista del dueño: respuestas en Questions and answers.

## Users / actors
- Equipo de un monorepo que quiere un config por paquete y presets compartidos.
- Autor de reglas que quiere ver, entender y probar las reglas que rigen un directorio.
- CI o gate (qagate) que ejecuta un solo `check` desde la raíz y debe cubrir todos los paquetes.

## User stories
- H1: Como equipo de un monorepo quiero un config por paquete que sume o pise reglas de la raíz para que cada paquete siga su propia convención.
- H2: Como equipo quiero reutilizar un preset con `extends` para no copiar el config en cada proyecto.
- H3: Como autor de reglas quiero listar los tipos, explicar uno, ver las reglas efectivas con su capa y probar mis reglas con casos para confiar en ellas antes de activarlas.

## Acceptance
Con un config en la raíz y otro en `packages/api` que hace `extends` de un preset integrado y pisa una regla por `id`, un solo `devbooster check` desde la raíz evalúa cada regla sobre los archivos de su directorio, reporta con rutas desde la raíz, `devbooster config packages/api` muestra de qué capa viene cada regla y `devbooster test-rules` ejecuta los casos declarados en las reglas.

## Invariants
- INV-1: `check`, `config`, `list`, `explain` y `test-rules` nunca modifican archivos del repo.
- INV-2: El mismo repo, config, versión y fecha producen la misma salida y el mismo código de salida.
- INV-3: Ningún comando usa la red ni ejecuta código del proyecto; un preset es solo datos y `test-rules` no lee archivos del proyecto.
- INV-4: Los únicos códigos de salida son 0, 1 y 2.
- INV-5: Una regla apagada, rebajada o sustituida nunca ocurre en silencio: `off` exige `reason` y produce un aviso, y `config` muestra la capa de cada regla.
- INV-6: Ningún mensaje ni error incluye valores secretos ni texto de archivos.

## Functional requirements (EARS)
### Descubrimiento y capas (H1)
- RF-1: CUANDO se ejecuta `check` sin `--config`, EL SISTEMA DEBERÁ descubrir todos los `.devbooster/config.yaml` que Git lista bajo la raíz del repo; con `--config <ruta>` EL SISTEMA DEBERÁ usar solo ese archivo, con el repo completo como ámbito.
- RF-2: EL SISTEMA DEBERÁ evaluar las reglas de un config solo sobre los archivos bajo su directorio, con las rutas de sus campos relativas a ese directorio, e imprimir los hallazgos con rutas relativas a la raíz del repo.
- RF-3: EL SISTEMA DEBERÁ aplicar las reglas del config de la raíz a todo el repo y las del config de un paquete solo a su directorio, de modo que un archivo reciba las reglas de todos los configs que lo contienen, y el más cercano gane.
- RF-4: CUANDO un config declara una regla con el mismo `id` que una de una capa más lejana (raíz, paquete padre o preset), EL SISTEMA DEBERÁ sustituirla, campo a campo, para los archivos de su directorio; SI el `type` difiere, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el `id` y los dos configs.
- RF-5: CUANDO una regla declara `severity: off`, EL SISTEMA DEBERÁ no evaluarla en ese ámbito, exigir `reason` como en una rebaja y emitir un aviso `downgrade` con destino `off`; SI falta `reason`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
- RF-6: CUANDO se indica `--package <dir>`, EL SISTEMA DEBERÁ evaluar solo los archivos bajo `<dir>` con las reglas que rigen allí (de las capas que lo contienen); SI `<dir>` no existe en el repo, no es un directorio o sale de la raíz, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
- RF-7: SI no existe ningún config (ni `--config`), ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando qué archivo falta, como antes; el config de la raíz no es obligatorio si algún paquete tiene el suyo.
### extends y presets (H2)
- RF-8: CUANDO un config declara `extends` (un texto o una lista), EL SISTEMA DEBERÁ resolver cada referencia en orden, de modo que las reglas de una referencia posterior sustituyan por `id` a las de las anteriores y las del propio config sustituyan a todas; SI hay un ciclo o más de 5 niveles, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
- RF-9: EL SISTEMA DEBERÁ aceptar como referencia un preset integrado (`devbooster:<nombre>`) o una ruta relativa a un archivo YAML versionado dentro del repo, resuelta desde el archivo que la declara; un preset solo puede contener `schema`, `rules` y `extends`, y SI la ruta sale del repo, no está en Git, es un enlace simbólico que sale o el archivo tiene otras claves, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
- RF-10: SI una regla de un preset declara una severidad menor que `blocker` sin `reason`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el preset; el aviso `downgrade` de una regla heredada indica la capa de la que viene.
- RF-11: EL SISTEMA DEBERÁ ofrecer los presets integrados `devbooster:react`, `devbooster:react-next` y `devbooster:react-vite`, cada uno con una regla de estructura de su plantilla en `blocker` (`react-structure`, `react-next-structure`, `react-vite-structure`) que exige los archivos de entrada que `devbooster create` genera, y un proyecto generado con una plantilla DEBERÁ pasar `check` con su preset.
- RF-12: SI una referencia `devbooster:<nombre>` no existe, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 listando los presets disponibles.
### Versión (H1)
- RF-13: CUANDO el config de la raíz declara `version` (igual a `X.Y.Z`, `^X.Y.Z`, `~X.Y.Z` o `>=X.Y.Z`), EL SISTEMA DEBERÁ terminar con código 2 indicando la versión pedida y la que se ejecuta si esta no la cumple, o si el valor es inválido; SI `version` aparece en un config que no es el de la raíz o en un preset, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
### Comandos de descubrimiento (H3)
- RF-14: CUANDO se ejecuta `devbooster config [ruta]` (por defecto la raíz), EL SISTEMA DEBERÁ imprimir, por cada regla que rige en ese directorio, su `id`, `type`, severidad efectiva, la capa de la que viene (raíz, directorio del paquete o preset) y, si está rebajada o apagada, su `reason` y `until`; con `--format json` el mismo contenido como JSON; SI `ruta` no es un directorio del repo, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
- RF-15: CUANDO se ejecuta `devbooster list rules`, EL SISTEMA DEBERÁ imprimir los 10 tipos de regla con una descripción de una línea, y con `--format json` la lista como JSON.
- RF-16: CUANDO se ejecuta `devbooster explain <tipo>`, EL SISTEMA DEBERÁ imprimir la descripción del tipo, su severidad por defecto, sus claves (obligatorias u opcionales, con su significado) y un ejemplo de config; SI el tipo no existe, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 listando los tipos válidos.
### Pruebas de reglas (H3)
- RF-17: DONDE una regla declara `tests` (lista de casos con `name`, `files` como mapa de ruta a contenido y `expect` como lista de hallazgos esperados con `file` y, opcionalmente, `line`), EL SISTEMA DEBERÁ aceptarla en cualquier tipo de regla y que `check` la ignore; SI un caso no tiene `name`, `files` o `expect`, tiene una ruta que sale del repo o una clave desconocida, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 con la ruta del campo.
- RF-18: CUANDO se ejecuta `devbooster test-rules`, EL SISTEMA DEBERÁ ejecutar cada caso de cada regla efectiva (de todas las capas, presets incluidos) evaluando solo esa regla sobre los archivos virtuales del caso en memoria, comparar los hallazgos con `expect` (mismos archivos y líneas, misma cantidad), imprimir cada caso como correcto o fallido con la diferencia y terminar con código 0 si todos pasan y 1 si alguno falla.
### Compatibilidad (H1, H2, H3)
- RF-19: SI hay un solo config en la raíz sin `extends`, `version`, `off` ni `tests`, y no se usan los comandos nuevos ni `--package`, ENTONCES EL SISTEMA DEBERÁ producir la misma salida y el mismo código de salida que antes de este cambio.

## Non-functional requirements
- NFR-1: `check` sobre un monorepo con 20 paquetes y 2 000 archivos TypeScript en total termina en menos de 10 s en la máquina de desarrollo del dueño [umbral propuesto; se mide con una prueba de humo].
- NFR-2: Los errores de config indican el archivo y la ruta del campo (por ejemplo `packages/api/.devbooster/config.yaml: rules[1].type`).

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | configs en la raíz y en `packages/api` | `check` | se descubren y se usan ambos |
| RF-1.E1 | edge | `--config alt.yaml` y otros configs versionados | `check --config alt.yaml` | solo se usa `alt.yaml`, con el repo completo como ámbito |
| RF-1.F1 | failure | un `.devbooster/config.yaml` ignorado por Git en un paquete | `check` | no se descubre |
| RF-1.S1 | security | un `.devbooster/config.yaml` que es un enlace simbólico a un archivo fuera del repo | `check` | exit 2; no se lee el destino |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | `include: ["src/**"]` en `packages/api/.devbooster/config.yaml` y un hallazgo en `packages/api/src/a.ts` | `check` | el hallazgo sale como `packages/api/src/a.ts` |
| RF-2.E1 | edge | el mismo patrón y un archivo `packages/web/src/b.ts` | `check` | el config de `api` no lo evalúa |
| RF-2.F1 | failure | un `manifest` relativo al paquete que no existe allí | `check` | exit 2 con la ruta completa desde la raíz |
| RF-2.S | n/a — resolución de rutas ya listadas por Git; la lectura confinada se cubre en RF-9.S1 | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | una regla en la raíz y otra distinta en `packages/api` | `check` | un archivo de `packages/api` recibe las dos; uno de `packages/web`, solo la de la raíz |
| RF-3.E1 | edge | tres niveles (`raíz`, `apps`, `apps/web`) | `check` | un archivo de `apps/web` recibe las reglas de los tres |
| RF-3.F1 | failure | un paquete sin config propio | `check` | recibe las reglas de la raíz |
| RF-3.S | n/a — combinación de reglas sin permisos | | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | el paquete redeclara `id: naming` con otro `patterns` | `check` | los archivos del paquete se evalúan con el del paquete y los demás con el de la raíz |
| RF-4.E1 | edge | el paquete cambia solo `severity` de la regla heredada | `check` | el resto de los campos viene de la raíz |
| RF-4.F1 | failure | el paquete redeclara `id: naming` con otro `type` | `check` | exit 2 con el `id` y los dos configs |
| RF-4.S | n/a — sustitución de datos sin permisos | | | |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | el paquete apaga una regla con `severity: off` y `reason` | `check` | no se evalúa en el paquete y sale el aviso `downgrade` a `off` |
| RF-5.E1 | edge | el paquete apaga una regla que solo existe en el preset | `check` | no se evalúa; `config` la muestra apagada con su capa |
| RF-5.F1 | failure | `severity: off` sin `reason` | `check` | exit 2 con `rules[n].reason` |
| RF-5.S | n/a — apagado declarado y avisado; el control de quién puede apagar llega con BP-39 | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | `--package packages/api` | `check` | solo hallazgos bajo `packages/api` y de las reglas que rigen allí |
| RF-6.E1 | edge | `--package packages/api/` con barra final | `check` | se normaliza y funciona igual |
| RF-6.F1 | failure | `--package no-existe` | `check` | exit 2 con el directorio |
| RF-6.S1 | security | `--package ../otro` o una ruta absoluta | `check` | exit 2; no se evalúa nada fuera de la raíz |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | ningún config en el repo | `check` | exit 2 indicando el archivo esperado |
| RF-7.E1 | edge | solo `packages/api` tiene config | `check` | se evalúa `packages/api`; la raíz no tiene reglas |
| RF-7.F1 | failure | el config de la raíz está vacío de reglas y no hay otros | `check` | exit 2 (`rules` obligatorio, como antes) |
| RF-7.S | n/a — comprobación de existencia sin permisos | | | |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | `extends: ["devbooster:react-next", "./presets/team.yaml"]` y reglas propias | `check` | orden: react-next, luego team, luego las propias, cada una sustituye por `id` |
| RF-8.E1 | edge | `extends` como un solo texto | `check` | se acepta como lista de uno |
| RF-8.F1 | failure | dos presets que se extienden entre sí | `check` | exit 2 por ciclo con el recorrido |
| RF-8.S1 | security | una cadena de más de 5 niveles | `check` | exit 2; no se agota la memoria |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | un preset local `./presets/web.yaml` versionado | `check` | se carga y valida con el mismo esquema |
| RF-9.E1 | edge | referencia relativa desde un preset en una subcarpeta | `check` | se resuelve desde el archivo que la declara |
| RF-9.F1 | failure | un preset con una clave `version` o `code` | `check` | exit 2 con el archivo y la clave |
| RF-9.S1 | security | referencia `../../fuera.yaml`, una ruta absoluta, un archivo no versionado o un enlace simbólico que sale | `check` | exit 2 en cada caso; no se lee el destino |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | un preset con una regla `warn` y `reason` | `check` | se carga; el aviso `downgrade` nombra la capa del preset |
| RF-10.E1 | edge | el proyecto pisa la severidad de esa regla con `blocker` | `check` | queda en `blocker` y sin aviso de rebaja |
| RF-10.F1 | failure | un preset con una regla `warn` sin `reason` | `check` | exit 2 con el preset y la ruta |
| RF-10.S | n/a — validación de datos sin permisos | | | |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | los archivos que genera la plantilla react-next (`app/layout.tsx`, `app/page.tsx`, …) y `extends: devbooster:react-next` | `check` | sin hallazgos |
| RF-11.E1 | edge | cada una de las tres plantillas con su preset | `check` | sin hallazgos en las tres |
| RF-11.F1 | failure | el proyecto react-next sin `app/layout.tsx` | `check` | hallazgo `blocker` de `react-next-structure` en `app` |
| RF-11.S | n/a — reglas de estructura sobre rutas ya listadas | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | `extends: devbooster:no-existe` | `check` | exit 2 listando `react`, `react-next` y `react-vite` |
| RF-12.E1 | edge | `devbooster:React-Next` con mayúsculas | `check` | exit 2: distingue mayúsculas |
| RF-12.F1 | failure | `devbooster:` sin nombre | `check` | exit 2 |
| RF-12.S | n/a — resolución de un nombre sin permisos | | | |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | `version: "^1.0.0"` con la versión 1.4.0 ejecutando | `check` | se evalúa |
| RF-13.E1 | edge | `version: ">=1.0.0"`, `~1.0.0` y `1.0.0` exacto con versiones que lo cumplen y no | `check` | pasa o falla según la regla |
| RF-13.F1 | failure | `version: "^2.0.0"` con la 1.4.0 | `check` | exit 2 con `^2.0.0` y `1.4.0` |
| RF-13.S1 | security | `version` en `packages/api/.devbooster/config.yaml` o en un preset, o un valor `"latest"` | `check` | exit 2 en cada caso |
### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | `devbooster config packages/api` con capas | se ejecuta | cada regla con `id`, `type`, severidad efectiva y capa |
| RF-14.E1 | edge | una regla rebajada y otra apagada | se ejecuta | ambas con `reason` y `until` |
| RF-14.F1 | failure | `devbooster config no-existe` | se ejecuta | exit 2 |
| RF-14.S1 | security | `devbooster config ../fuera` | se ejecuta | exit 2; no se lee nada fuera de la raíz |
### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | `devbooster list rules` | se ejecuta | los 10 tipos con su descripción |
| RF-15.E1 | edge | `list rules --format json` | se ejecuta | una lista JSON con `type` y `description` |
| RF-15.F1 | failure | `list otra-cosa` | se ejecuta | exit 2 con el uso |
| RF-15.S | n/a — listado estático sin permisos | | | |
### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | `devbooster explain file-naming` | se ejecuta | descripción, severidad por defecto, claves y un ejemplo |
| RF-16.E1 | edge | `explain env-mirror` | se ejecuta | marca `mirror` como obligatorio |
| RF-16.F1 | failure | `explain nada` | se ejecuta | exit 2 listando los 10 tipos |
| RF-16.S | n/a — documentación estática sin permisos | | | |
### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | una regla con un caso válido | `check` | se ignora `tests` y el resultado no cambia |
| RF-17.E1 | edge | `tests` en reglas de tipos distintos | `check` | se aceptan en todos |
| RF-17.F1 | failure | un caso sin `name` o con una clave `extra` | `check` | exit 2 con `rules[n].tests[m]` |
| RF-17.S1 | security | un caso con `files: {"../x": "..."}` o una ruta absoluta | `check` | exit 2; no se escribe ni se lee fuera |
### RF-18
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-18.H1 | happy | una regla `file-naming` con un caso que falla y otro que pasa, ambos correctos | `test-rules` | los dos correctos y exit 0 |
| RF-18.E1 | edge | un caso con `expect: []` y archivos que cumplen | `test-rules` | correcto |
| RF-18.F1 | failure | un caso cuyo `expect` no coincide con el resultado | `test-rules` | caso fallido con la diferencia y exit 1 |
| RF-18.S1 | security | un caso cuyo contenido es código con efectos (`throw`, `eval`) | `test-rules` | solo se analiza; no se ejecuta ni se toca el disco |
### RF-19
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-19.H1 | happy | un config de HU-1 a HU-3 en la raíz | `check` | salida y exit idénticos a los anteriores |
| RF-19.E1 | edge | `--format json` sin hallazgos | `check` | `{schema, findings: [], summary}` sin campos nuevos |
| RF-19.F1 | failure | una regla con `severity: warn` sin `reason` en un config de la raíz | `check` | exit 2 como en HU-3, sin cambios |
| RF-19.S | n/a — compatibilidad de salida sin permisos | | | |

## Out of scope
- Presets publicados (paquetes npm), presets bloqueables y plugins de reglas con código: BP-39.
- Presets de paquetes del workspace (`@acme/…`): se difieren con BP-39; en esta historia solo integrados y rutas relativas.
- Instalar o descargar la versión fijada de DevBooster (qagate, BP-41): aquí solo se valida la versión que se ejecuta.
- Presets de arquitectura estricta, código prohibido o variables de entorno: los integrados describen solo la estructura de las plantillas.
- Reglas efectivas por archivo (`config` trabaja por directorio) y fixtures en carpetas.

## Completion criteria
- Todos los escenarios probados y en verde; `check-scenarios.mjs` sin faltantes.
- Demo manual: un monorepo con un config en la raíz, otro en un paquete con `extends: devbooster:react-next`, una regla pisada por `id` y otra apagada con motivo; `check` evalúa cada capa con sus rutas, `config`, `list rules`, `explain` y `test-rules` funcionan.
- Prueba de humo de NFR-1 registrada.

## Questions and answers
1. ¿Las rutas de un config son relativas a qué? → Al directorio del config.
2. ¿Cómo se combinan raíz y paquete? → La raíz aplica a todo; el paquete suma o pisa por `id`; `severity: off` apaga.
3. ¿Qué hace `check` con la versión de la raíz? → La valida y falla (exit 2) si no coincide; no instala nada.
4. ¿Qué admite `extends`? → Presets integrados y rutas relativas; los paquetes del workspace y los publicados se difieren.
5. ¿Qué presets integrados hay? → Uno por plantilla (`react`, `react-next`, `react-vite`), con la estructura que `create` genera, en `blocker`.
6. ¿Un preset puede rebajar? → Sí, con su `reason`, validado como en un config; el aviso nombra la capa.
7. ¿Qué muestra `devbooster config`? → Las reglas efectivas de un directorio con su capa y su rebaja.
8. ¿`list rules` y `explain`? → `list` muestra los tipos disponibles y `explain` un tipo; las reglas activas se ven con `config`.
9. ¿Dónde viven las fixtures? → En el config, dentro de la regla, con archivos virtuales; `test-rules` las ejecuta en memoria.
10. ¿Sobre qué archivos evalúa un config de paquete? → Los de su directorio.
11. ¿Cómo se descubren los configs? → Por la lista de Git, con `--package` para acotar.
Interpretaciones a confirmar: (a) `severity: off` exige `reason` y cuenta como rebaja (aviso `downgrade` a `off`); (b) el config de la raíz no es obligatorio si algún paquete tiene el suyo; (c) con `--config` no hay descubrimiento y el ámbito es el repo completo; (d) la sustitución por `id` mezcla las claves de primer nivel de la regla y reemplaza arreglos y objetos completos; (e) un preset puede hacer `extends` de otro, hasta 5 niveles; (f) `version` se compara con la versión del paquete que se ejecuta y no admite etiquetas de versión previa; (g) `test-rules` también ejecuta los casos de las reglas que vienen de presets; (h) hay 10 tipos de regla (en la entrevista dije 15 por error); (i) el umbral de NFR-1; (j) `severity: off` es un valor nuevo del esquema: ningún config existente puede usarlo, así que no hay cambio de contrato.

## Open questions
- Ninguna sin resolver; solo las interpretaciones a confirmar listadas arriba.

## Delivery evidence
- Base c00db5a; test(red) 1885a40 (76 escenarios con test, `check-scenarios.mjs --strict` sin faltantes). Rojo ejecutado: 6 suites fallaban antes de la implementación.
- Implementación B1..B5 en 75862f6, 08376ef, ed7c31e, 0a40b22 y 5e1d461. `yarn test`: 42 suites, 494 tests en verde (incluye los de HU-1 a HU-5 sin cambios). `yarn build` sin errores. `check-frozen-tests --base c00db5a --red 1885a40`: PASS. `check-branch-trace` sobre los archivos de este cambio: PASS.
- Demo manual en un repo temporal con un monorepo: un solo `check` desde la raíz evaluó la raíz, `packages/api` (que pisó una regla por `id` y rebajó otra con motivo) y `packages/web` (con `extends: devbooster:react-next` y una regla apagada con motivo); los hallazgos salieron con rutas desde la raíz y los avisos con su capa. `config packages/web` y `config packages/api --format json` mostraron las reglas efectivas con su capa y rebaja; `list rules` mostró los 10 tipos; `explain env-mirror` marcó `mirror` como obligatorio; `test-rules` ejecutó los casos en memoria; `version: "^2.0.0"` dio exit 2 con las dos versiones; `list` sin argumento siguió listando las plantillas.
- NFR-1: un monorepo de 20 paquetes y 2 021 archivos TypeScript, con un config por paquete, en 0,55 s (umbral propuesto: menos de 10 s).
- Decisión durante la construcción: un `tests` no se hereda entre capas (cada definición de una regla trae los suyos); la demo mostró que heredarlos hacía correr los casos de la regla de la raíz contra la definición del paquete. Los casos de una regla apagada no se ejecutan.
- Revisión independiente (a30e813): 10 hallazgos verificados con `dist/main.js`. Corregidos en código sin cambiar tests existentes: `id` duplicado dentro de un config o preset ahora es exit 2 (antes se fusionaba en silencio); `ignore.files` se compara con la ruta del ámbito y se prefija después; los avisos de una regla heredada y pisada ya no salen duplicados; un `parse-error` sale una sola vez con la ruta desde la raíz; los mensajes de `folder-structure`, `env-declared`, `env-mirror` y `workspace-deps` nombran los archivos desde la raíz; los errores de `config` se escapan en stderr (INV-6); `list --help` y `list rules --format=json` ya no dan exit 2. Diferidos (ver deferred): resolución de `extends` y texto de RF-9, formato de errores de validación, `test-rules` con reglas `off`, etiqueta de capa de una rebaja heredada. Tests de estos arreglos aprobados por el owner como AMEND-006-A (500 tests en verde). `yarn test` 494 verdes, `yarn build` OK, frozen y branch-trace PASS.
- Sin ejecutar: `yarn lint` (config previa rota, diferida).
