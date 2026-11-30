# Spec 001 — devbooster check (núcleo)
> Status: draft · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-1 — `devbooster check` de punta a punta (config, `file-naming`, texto/JSON, exit 0/1/2, `supports check`)
Artifacts: spec+plan+tasks

## Context and goal
Hoy las convenciones mecánicas (nombres de archivo, estructura) las comprueba un agente revisor con un LLM, o un plugin del gate de CI que duplica la definición. DevBooster no comprueba nada. Esta historia entrega el primer chequeo determinista de punta a punta: una persona declara reglas de nombres de archivo en un archivo de configuración, ejecuta `devbooster check` y obtiene hallazgos legibles o en JSON y un código de salida que un CI o un agente puede usar, sin gastar tokens. Decisión de origen: vault `decisions/2026-11-29 Reglas mecánicas en DevBooster, qagate como gate` (borrador).

## Users / actors
- Desarrollador que ejecuta `check` en local.
- CI o gate (qagate) que ejecuta `check --format json` y decide por el código de salida.
- Agente (revisor de rigorkit) que lo ejecuta y consume el resultado.

## User stories
- H1: Como desarrollador quiero declarar reglas y ejecutar `devbooster check` para saber qué archivos incumplen mis convenciones.
- H2: Como responsable del CI quiero que el código de salida distinga "falla el gate", "pasa" y "error de uso o config" para decidir sin interpretar texto.
- H3: Como consumidor automático (qagate, rigorkit) quiero una salida JSON estable y un modo de detectar que `check` existe para integrarme sin parsear texto.

## Acceptance
En un repo con un config válido que declara una regla de nombres de archivo, `devbooster check` lista cada archivo versionado que incumple, con regla, severidad, archivo, línea y mensaje; sale con 1 si hay un hallazgo `blocker`, con 0 si no, y con 2 si el uso o el config son erróneos, y nunca da como pasado un chequeo que no pudo evaluar.

## Invariants
- INV-1: `check` nunca modifica archivos del repo.
- INV-2: El mismo repo, config y versión producen la misma salida y el mismo código de salida.
- INV-3: `check` no usa la red ni ejecuta código del proyecto evaluado.
- INV-4: Los únicos códigos de salida de `check` son 0, 1 y 2.

## Functional requirements (EARS)
### Ejecución y alcance (H1)
- RF-1: CUANDO se ejecuta `devbooster check` en un repo Git con config válido, EL SISTEMA DEBERÁ evaluar cada regla sobre los archivos que Git conoce y que no están ignorados (rastreados y nuevos no ignorados).
- RF-2: SI no existe `.devbooster/config.yaml` en la raíz del repo y no se indicó `--config`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 e indicar qué archivo falta y cómo crearlo.
- RF-3: CUANDO se indica `--config <ruta>`, EL SISTEMA DEBERÁ usar ese archivo en lugar del de la raíz.
- RF-4: SI el config es inválido (YAML ilegible, `schema` distinto de 1, clave o tipo de regla desconocido, o campo obligatorio ausente), ENTONCES EL SISTEMA DEBERÁ terminar con código 2, listar todos los errores con su ruta dentro del config y no evaluar ninguna regla.
- RF-5: SI el directorio de trabajo no pertenece a un repo Git, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 e indicar que `check` requiere un repo Git.
### Regla file-naming (H1)
- RF-6: CUANDO una regla `file-naming` declara `include` y patrones de nombre, EL SISTEMA DEBERÁ reportar un hallazgo por cada archivo bajo `include` cuyo nombre no coincide con ninguno de los patrones, con un mensaje que indica que el nombre no cumple la regla y una sugerencia que lista los patrones aceptados en el orden declarado.
- RF-7: DONDE una regla declara `exclude`, EL SISTEMA DEBERÁ no evaluar los archivos que coincidan con él.
- RF-8: CUANDO una regla declara `id`, EL SISTEMA DEBERÁ exigir que sea único en el config y usarlo como identificador de sus hallazgos.
### Severidad y código de salida (H2)
- RF-9: CUANDO una regla declara `severity` (`blocker`, `warn` o `info`), EL SISTEMA DEBERÁ asignarla a sus hallazgos, y `blocker` si no la declara.
- RF-10: SI existe al menos un hallazgo `blocker`, ENTONCES EL SISTEMA DEBERÁ terminar con código 1.
- RF-11: SI no hay hallazgos `blocker` (ninguno, o solo `warn` e `info`), ENTONCES EL SISTEMA DEBERÁ terminar con código 0.
### Salida (H3)
- RF-12: CUANDO el formato es texto (por defecto), EL SISTEMA DEBERÁ imprimir los hallazgos agrupados por archivo con regla, severidad, línea, mensaje y sugerencia, y un resumen final con el conteo por severidad.
- RF-13: CUANDO se indica `--format json`, EL SISTEMA DEBERÁ imprimir por la salida estándar un único documento JSON con `schema`, la lista de hallazgos (`rule`, `severity`, `file`, `line`, `message`, `hint`) y el resumen por severidad.
- RF-14: EL SISTEMA DEBERÁ ordenar los hallazgos por archivo, línea e id de regla, y la línea de un hallazgo de nombre de archivo es 1.
- RF-15: SI el valor de `--format` no es `text` ni `json`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 e indicar los valores válidos.
- RF-16: SI la ejecución termina con código 2 en modo JSON, ENTONCES EL SISTEMA DEBERÁ escribir los errores por la salida de errores y dejar la salida estándar vacía.
### Detección por rigorkit (H3)
- RF-17: CUANDO se ejecuta `devbooster supports check`, EL SISTEMA DEBERÁ imprimir `devbooster-supports-v1` y terminar con código 0.

## Non-functional requirements
- NFR-1: `check` sobre un repo de 10 000 archivos y 20 reglas `file-naming` termina en menos de 5 s en la máquina de desarrollo del dueño [medido con una prueba de humo].
- NFR-2: Los mensajes de error de config indican la ruta del campo (por ejemplo `rules[2].type`).

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | repo Git con config válido y un archivo que incumple | se ejecuta `check` | el archivo aparece en el resultado |
| RF-1.E1 | edge | un archivo nuevo sin añadir a Git y otro ignorado por `.gitignore`, ambos incumplen | se ejecuta `check` | solo el nuevo no ignorado se evalúa y reporta |
| RF-1.F1 | failure | Git falla al listar los archivos (repo corrupto) | se ejecuta `check` | exit 2 con el error de Git y sin resultado parcial |
| RF-1.E2 | edge | repo Git sin ningún archivo evaluable bajo ninguna regla | se ejecuta `check` | termina con 0 y resumen en cero, sin error |
| RF-1.S1 | security | un enlace simbólico versionado apunta fuera del repo | se ejecuta `check` | solo se evalúa su nombre dentro del repo; no se lee ni recorre el destino |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | repo sin `.devbooster/config.yaml` y sin `--config` | se ejecuta `check` | exit 2 y mensaje con el archivo esperado y cómo crearlo |
| RF-2.E1 | edge | existe `.devbooster/` vacío, sin config | se ejecuta `check` | exit 2, mismo mensaje |
| RF-2.F1 | failure | `.devbooster/config.yaml` es un directorio | se ejecuta `check` | exit 2 con mensaje de que no es un archivo legible |
| RF-2.S | n/a — la ausencia de config no abre ninguna superficie de permisos ni de usuario | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | config válido en otra ruta | `check --config <ruta>` | usa ese config y ignora el de la raíz |
| RF-3.E1 | edge | `--config` con ruta relativa y ejecutado desde un subdirectorio | `check --config` | la ruta se resuelve respecto al directorio de trabajo |
| RF-3.F1 | failure | `--config` apunta a un archivo inexistente | `check --config` | exit 2 con mensaje del archivo faltante, sin recurrir al de la raíz |
| RF-3.S | n/a — la ruta la pone quien ejecuta y solo se lee; no cruza usuarios ni permisos | | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | config con todos los campos correctos | se ejecuta `check` | se evalúan las reglas |
| RF-4.E1 | edge | config con tres errores a la vez (schema, tipo desconocido, id ausente) | se ejecuta `check` | exit 2 y los tres errores listados con su ruta; ninguna regla se evalúa |
| RF-4.F1 | failure | YAML con sintaxis rota | se ejecuta `check` | exit 2 con línea y columna del error de YAML |
| RF-4.S1 | security | `include` con `../` que sale de la raíz del repo | se ejecuta `check` | exit 2 con error de ruta; no se evalúa nada fuera del repo |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | directorio dentro de un repo Git | se ejecuta `check` | se evalúa el repo completo desde su raíz |
| RF-5.E1 | edge | repo Git recién creado sin commits | se ejecuta `check` | se evalúan los archivos nuevos no ignorados |
| RF-5.F1 | failure | directorio sin Git | se ejecuta `check` | exit 2 con mensaje de que requiere un repo Git |
| RF-5.S | n/a — no hay usuarios ni permisos; es una precondición del entorno | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | patrón `*.hook.ts` bajo `src/hooks/**` y un archivo `useX.ts` ahí | se ejecuta `check` | hallazgo para `useX.ts` |
| RF-6.H2 | happy | regla con dos patrones aceptados y un archivo que incumple | se ejecuta `check` | la sugerencia lista ambos patrones en el orden declarado |
| RF-6.E1 | edge | un archivo cuyo nombre coincide con el segundo de dos patrones | se ejecuta `check` | no hay hallazgo (basta un patrón) |
| RF-6.F1 | failure | un archivo cuyo nombre coincide con un patrón pero está fuera de `include` | se ejecuta `check` | no se evalúa ni se reporta |
| RF-6.S1 | security | nombre de archivo con caracteres de control o saltos de línea | se ejecuta `check` | el nombre se imprime escapado en texto y JSON sin romper el formato |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | `exclude: ["**/*.test.ts"]` y un test que incumple | se ejecuta `check` | el test no se reporta |
| RF-7.E1 | edge | un archivo coincide con `include` y con `exclude` | se ejecuta `check` | `exclude` gana y no se evalúa |
| RF-7.F1 | failure | `exclude` con patrón inválido | se ejecuta `check` | exit 2 con ruta del campo (RF-4) |
| RF-7.S | n/a — `exclude` solo restringe qué se evalúa; no concede acceso | | | |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | dos reglas con ids distintos | se ejecuta `check` | cada hallazgo lleva el id de su regla |
| RF-8.E1 | edge | ids que solo difieren en mayúsculas | se ejecuta `check` | se tratan como distintos y se ejecutan |
| RF-8.F1 | failure | dos reglas con el mismo id | se ejecuta `check` | exit 2 indicando el id duplicado y ambas posiciones |
| RF-8.S | n/a — el id es una etiqueta de salida sin efecto de permisos | | | |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | regla con `severity: warn` | se ejecuta `check` | sus hallazgos salen con `warn` |
| RF-9.E1 | edge | regla sin `severity` | se ejecuta `check` | sus hallazgos salen con `blocker` |
| RF-9.F1 | failure | `severity: critical` | se ejecuta `check` | exit 2 con error de config y los valores válidos |
| RF-9.S | n/a — la severidad solo clasifica; el control de quién puede rebajarla llega en HU-3 | | | |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | un hallazgo `blocker` | se ejecuta `check` | exit 1 |
| RF-10.E1 | edge | un `blocker` junto a cientos de `warn` | se ejecuta `check` | exit 1 |
| RF-10.F1 | failure | un hallazgo `blocker` y el config además tiene un error | se ejecuta `check` | exit 2 (el error de config prevalece; no hay hallazgos) |
| RF-10.S | n/a — el código de salida no depende de usuario ni de permisos | | | |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | ningún hallazgo | se ejecuta `check` | exit 0 |
| RF-11.E1 | edge | solo hallazgos `warn` e `info` | se ejecuta `check` | exit 0 y se imprimen |
| RF-11.F1 | failure | salida estándar cerrada por el consumidor | se ejecuta `check` | termina sin colgarse, con el código que corresponde a los hallazgos |
| RF-11.S | n/a — el código de salida no depende de usuario ni de permisos | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | dos hallazgos en dos archivos | formato texto | agrupados por archivo con regla, severidad, línea, mensaje, sugerencia y resumen |
| RF-12.E1 | edge | ningún hallazgo | formato texto | resumen con conteos en cero |
| RF-12.F | n/a — formato de presentación; las fallas de entrada se cubren en RF-4, RF-15 y RF-16 | | | |
| RF-12.S | n/a — la salida de texto no maneja datos sensibles; el escape de nombres se cubre en RF-6.S1 | | | |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | un hallazgo | `check --format json` | un único JSON con `schema`, hallazgos con los seis campos y resumen |
| RF-13.E1 | edge | ningún hallazgo | `check --format json` | JSON con lista vacía y resumen en cero |
| RF-13.F1 | failure | el JSON se redirige a un archivo | `check --format json` | el archivo contiene solo el JSON, sin avisos ni color |
| RF-13.S1 | security | nombre de archivo con comillas o caracteres de control | `check --format json` | el JSON sigue siendo válido y el nombre se conserva escapado |
### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | hallazgos en archivos `b.ts` y `a.ts` | se ejecuta `check` | `a.ts` precede a `b.ts` |
| RF-14.E1 | edge | dos reglas incumplidas por el mismo archivo | se ejecuta `check` | orden por id de regla y mismo `line` 1 |
| RF-14.F1 | failure | dos ejecuciones consecutivas sin cambios | se ejecuta `check` dos veces | salidas idénticas byte a byte |
| RF-14.S | n/a — el orden no afecta permisos ni aislamiento | | | |
### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | `--format text` | se ejecuta `check` | salida de texto |
| RF-15.E1 | edge | `--format JSON` en mayúsculas | se ejecuta `check` | exit 2: el valor distingue mayúsculas |
| RF-15.F1 | failure | `--format xml` | se ejecuta `check` | exit 2 con los valores válidos y sin evaluar reglas |
| RF-15.S | n/a — validación de un argumento de texto sin permisos | | | |
### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | `--format json` y config inexistente | se ejecuta `check` | exit 2, error por stderr, stdout vacío |
| RF-16.E1 | edge | `--format json` y config con varios errores | se ejecuta `check` | todos los errores por stderr, stdout vacío |
| RF-16.F1 | failure | `--format json` fuera de repo Git | se ejecuta `check` | exit 2, error por stderr, stdout vacío |
| RF-16.S | n/a — reparto de canales de salida sin permisos | | | |
### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | `devbooster supports check` | se ejecuta | imprime `devbooster-supports-v1` y exit 0 |
| RF-17.E1 | edge | `supports check` con un argumento extra | se ejecuta | exit 1 sin salida, igual que los helpers existentes |
| RF-17.F1 | failure | `supports unknown` | se ejecuta | exit 1 sin salida |
| RF-17.S | n/a — handshake de solo lectura sin permisos | | | |

## Out of scope
- Tipos de regla distintos de `file-naming` (`folder-structure`, `import-boundaries`, `forbidden-code`, `required-code`): HU-2.
- Rebaja de severidad con `reason`, `ignore`, baseline, `--changed` y `--base`: HU-3.
- Config por paquete, `extends`, presets, `devbooster config`, `list rules`, `explain`, `test-rules`: HU-4.
- Reglas integradas `workspace-deps` y `env-manifest`: HU-5.
- Convenciones predefinidas de nombres (kebab-case y similares): solo patrones.
- Autofix, instalación desde qagate, hooks y permisos del harness: fuera del repo o diferidos (BP-35 a BP-41).

## Completion criteria
- Todos los escenarios probados y en verde; `check-scenarios.mjs` sin faltantes.
- Demo manual: en un repo de ejemplo con una regla `*.hook.ts`, `check` lista el archivo que incumple, `--format json` lo entrega parseable y el exit code es 1; al corregirlo, exit 0.
- Prueba de humo de NFR-1 ejecutada y registrada.

## Questions and answers
1. ¿Cómo se declara el nombre esperado? → Por patrón de nombre (glob, como `*.hook.ts`); sin convenciones predefinidas.
2. ¿Qué archivos recorre? → Los que Git conoce y no están ignorados; sin repo Git, error de uso. Interpretación a confirmar: incluye los archivos nuevos no ignorados además de los rastreados, para detectar problemas antes del primer `git add`.
3. ¿Sin config? → Error de uso, exit 2, nunca pasa en silencio.
4. ¿Dónde está el config? → `.devbooster/config.yaml` en la raíz del repo; `--config` permite otro.
5. ¿Qué trae la salida? → `{rule, severity, file, line, message, hint}`, orden estable, texto agrupado con resumen y JSON con versión de esquema.
6. ¿Config con errores? → Estricto: exit 2 con todos los errores y sin evaluar reglas.
7. ¿Severidades? → `blocker`, `warn`, `info`; solo `blocker` da exit 1.

## Open questions
- Ninguna sin resolver. Pendiente solo confirmar la interpretación de la pregunta 2.

## Amendments
- AMEND-001-A (2026-11-30, aprobada por el dueño): los tests de `check.test.ts` y `DevBoosterCLI.test.ts` no deben usar el objeto global `jest`, porque Jest no lo inyecta con `--experimental-vm-modules`. Sustituido por un contador y stubs manuales en 028df26. No cambia ningún escenario ni RF; la spec (WHAT) queda igual.

- AMEND-001-B (2026-11-30, aprobada por el dueño): añadir `src/infrastructure/hardening.test.ts` con tests para las correcciones de la revisión independiente (EPIPE en stdout, patrón no compilable, entradas de repos anidados). Solo añade tests; no cambia ningún RF ni escenario existente.

## Delivery evidence
- Base 1bac752; test(red) c824751 (56 escenarios con test; `check-scenarios.mjs --strict`: 70 escenarios, sin faltantes). El rojo **nunca se ejecutó** (no había `node_modules`); no hay evidencia de rojo.
- Implementación B1..B4 en ab9db03, 4eaedf8, a3c8bde, e11b1c8, citas RF/INV y la corrección d0c3934. Primera ejecución del dueño: 2 suites fallaron (uso de `parseDocument` contra la declaración ambiente de `yaml`; nombres con saltos de línea que escapaban de `include`); ambos corregidos en d0c3934.
- Verde: `yarn test` en la rama, 8 suites y 66 tests pasados (reportado por el dueño y repetido en esta sesión con `rigorkit script test-summary yarn test`, exit 0). `yarn.lock` con `picomatch` por la instalación del dueño.
- Sin ejecutar: `yarn lint`, `yarn build` (compilación de `tsc` no probada fuera de ts-jest), demo manual de la spec y humo de NFR-1 (10 000 archivos, menos de 5 s).
- Enmienda de tests: 028df26 quita el objeto global `jest` de `check.test.ts` y `DevBoosterCLI.test.ts` (Jest no lo inyecta con `--experimental-vm-modules`; sin escenario cambiado). Su mensaje no cita la enmienda: `check-frozen-tests.mjs --base 1bac752 --red c824751` falla con 2 errores aunque AMEND-001-A está aprobada (ver Amendments).
- `check-branch-trace.mjs --base 1bac752` falla solo en `DevBoosterCLI.test.ts:34` (test D4 sin cita RF/INV, fuera de los escenarios de la spec).
- Desviaciones del plan: el id de regla admite cualquier texto no vacío (RF-8.E1 exige distinguir mayúsculas; el plan decía kebab-case); `supports.ts` añadido para probar RF-17; parseo con `yaml.parse` en vez de `parseDocument`; el matcher neutraliza caracteres de control antes de comparar.
- Revisión independiente (2026-11-30, un revisor de solo lectura sobre 1bac752..HEAD): sin RF/INV sin implementar ni violaciones de capas. Corregido en la rama: (media) `check | head` dejaba un EPIPE asíncrono sin manejar y salía con 1 en vez del código de los hallazgos (RF-11.F1); (media) un patrón que `picomatch` no compila fallaba tarde y sin ruta del campo (RF-7.F1), ahora se valida al cargar; (baja) entradas de repos anidados terminadas en `/` generaban un hallazgo falso con nombre vacío; (baja) `root()` recortaba espacios de la ruta. Los 66 tests siguen en verde tras el cambio. Sus tests se añadieron con AMEND-001-B.
- Aceptado sin cambio (bajo): patrones de glob costosos desde un config no confiable (sin límite de comodines); `--config` y `.devbooster/config.yaml` siguen symlinks; el exit 2 de commander depende de que `check` sea el primer argumento.
- Verificación en esta sesión (2026-11-30): `yarn build` sin errores; `yarn test` 9 suites, 69 tests en verde. `yarn lint`: ~183 errores, todos de configuración previa (`@typescript-eslint/prefer-const` inexistente e `import/*` contra el sufijo `.js` de ESM); en el código de HU-1 solo había 3 `no-control-regex`, resueltos con excepción justificada. Registrado como diferido del repo.
- Demo manual (build en un repo Git temporal): regla `*.hook.ts` sobre `src/hooks/**`: `useX.ts` → hallazgo y exit 1; `--format json` parseable; tras renombrar → exit 0; `--config nope.yaml` → exit 2 con el archivo faltante; `--bogus` → exit 2; `supports check` → `devbooster-supports-v1`, exit 0; `check | head -1` con solo warnings → exit 0.
- NFR-1: 10 001 archivos y 20 reglas (10 000 hallazgos) en 0,14 s con `--format json`.
- Sin ejecutar: la prueba de cada regla contra repos reales (la hará el dueño). `yarn lint:fix` del dueño dejó 15 archivos previos reformateados sin commit; no son de este cambio.
