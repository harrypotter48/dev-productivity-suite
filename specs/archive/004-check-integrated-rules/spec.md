# Spec 004 — Reglas integradas de devbooster check
> Status: draft · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-5 — Reglas integradas `workspace-deps` y la división de `env-manifest` (portadas de qagate, con paridad de tests)
Artifacts: spec+plan+tasks

## Context and goal
qagate hoy ejecuta en su fase Scan dos plugins que son funciones puras del repositorio: `workspace-dependencies` y `environment-manifest`. Según la decisión de origen (vault `decisions/2026-11-29 Reglas mecánicas en DevBooster, qagate como gate`, borrador), lo que se comprueba leyendo archivos vive en DevBooster y qagate lo invoca. Esta historia porta ambos como reglas de DevBooster, con el mismo comportamiento, y divide `environment-manifest` en cuatro reglas con severidad propia: `env-declared`, `env-mirror`, `env-delivery` y `env-secrets`. La paridad se demuestra portando los casos de los tests de qagate como escenarios. Fuentes del comportamiento: `testpulse/packages/server/src/infrastructure/plugins/{workspace-dependencies,environment-manifest}-plugin.ts` y sus `.spec.ts`.

## Users / actors
- Desarrollador que declara reglas y ejecuta `check` en local.
- CI o gate (qagate) que ejecutará `check` en lugar de sus plugins (migración en BP-41).

## User stories
- H1: Como mantenedor de un monorepo quiero detectar paquetes del workspace importados sin declararlos en su `package.json`.
- H2: Como responsable de despliegue quiero comprobar que cada variable de entorno que el código lee está declarada en el manifiesto y llega a los servicios y al ejemplo, y que el ejemplo no contiene secretos reales.

## Acceptance
Con un config que declara las reglas `workspace-deps`, `env-declared`, `env-mirror`, `env-delivery` y `env-secrets`, `devbooster check` reproduce los resultados de los plugins de qagate sobre los mismos casos (mismo archivo, misma línea, misma condición), con mensajes en español, y termina con exit 2, sin evaluar nada, cuando un archivo declarado falta o no se puede leer.

## Invariants
- INV-1: `check` nunca modifica archivos del repo.
- INV-2: El mismo repo, config y versión producen la misma salida y el mismo código de salida.
- INV-3: `check` no usa la red ni ejecuta código del proyecto evaluado; los archivos se leen y se parsean, no se ejecutan ni se importan.
- INV-4: Los únicos códigos de salida de `check` son 0, 1 y 2.
- INV-5: Un archivo que debía leerse y no pudo leerse nunca cuenta como evaluado sin hallazgos.
- INV-6: Ningún hallazgo, mensaje de error ni sugerencia contiene el valor de una variable secreta, de una fila del manifiesto ni el texto de un archivo Compose.

## Functional requirements (EARS)
### workspace-deps (H1)
- RF-1: CUANDO una regla `workspace-deps` declara `packageGroups`, EL SISTEMA DEBERÁ considerar paquetes del workspace a los subdirectorios directos de cada grupo que contienen un `package.json`.
- RF-2: EL SISTEMA DEBERÁ reportar, por cada paquete y cada paquete interno que sus archivos de código importan sin declararlo en `dependencies`, `devDependencies`, `peerDependencies` ni `optionalDependencies`, un solo hallazgo en el archivo y la línea del primer import, contando todas las formas de import de la historia 002 y los archivos de prueba.
- RF-3: EL SISTEMA DEBERÁ identificar el paquete importado por su nombre (`@ámbito/paquete` para un import con ámbito y el primer segmento para uno sin ámbito), aunque el import apunte a una subruta, e ignorar los imports del propio paquete.
- RF-4: EL SISTEMA DEBERÁ analizar solo los directorios `sourceDirs` de cada paquete (por defecto `src` y `app`, si existen), solo archivos `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs` y `.cjs` que no sean de declaración (`.d.ts`), y omitir lo que esté bajo una carpeta o tenga un nombre que figure en `excludeDirs` (por defecto `node_modules`, `.git`, `.next`, `.turbo`, `dist`, `build` y `coverage`).
- RF-5: EL SISTEMA DEBERÁ considerar interno a un paquete importado si es un paquete del workspace por su nombre o si su texto empieza por alguno de `internalPrefixes`.
- RF-6: SI no se encuentra ningún paquete, un grupo no existe o un `package.json` no es JSON válido o no tiene `name` de texto, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el archivo o el grupo, sin evaluar reglas.
### env-declared (H2)
- RF-7: CUANDO una regla `env-declared` declara `manifest` y `sourceDirs`, EL SISTEMA DEBERÁ reportar, una vez por archivo y variable, cada lectura de una variable con nombre en mayúsculas (`process.env.X`, `process.env["X"]`, desestructuración de `process.env` o una llamada a uno de los `readers` con texto fijo) cuya variable no está declarada en el manifiesto, en el archivo y la línea de la lectura.
- RF-8: EL SISTEMA DEBERÁ ignorar lecturas dentro de comentarios o cadenas, llamadas a lectores no configurados o con claves que no son nombres en mayúsculas, archivos de declaración (`.d.ts`), archivos de prueba (nombres con `.spec.` o `.test.`) y lo que esté bajo carpetas de `excludeDirs` (por defecto las de RF-4 más `__tests__`, `test`, `tests`, `fixtures` y `e2e`).
- RF-9: EL SISTEMA DEBERÁ reportar en el manifiesto y en la línea de la fila cada fila mal formada (columnas distintas de las declaradas, nombre inválido, variable duplicada, requisito, fase, marca de secreto, aplicación o alias inválidos) sin incluir los valores de la fila.
### env-mirror (H2)
- RF-10: CUANDO una regla `env-mirror` declara `mirror`, EL SISTEMA DEBERÁ reportar en el archivo del espejo, línea 1, que el texto literal exportado con `exportName` difiere del manifiesto (normalizando saltos de línea) o no existe como texto literal, sin ejecutar el archivo.
- RF-11: SI una regla `env-mirror` no declara `mirror`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando la ruta del campo.
### env-delivery (H2)
- RF-12: CUANDO una regla `env-delivery` declara `environments`, EL SISTEMA DEBERÁ reportar en el archivo Compose del entorno, línea 1, cada entrada requerida en ese entorno (`all` o su nombre), de fase distinta de `build` y con servicio, cuyo nombre no figura en el `environment` del servicio mapeado (lista, mapa, anclas, mezclas y formato de flujo), aceptando un `env_file` no vacío solo si el entorno declara `allowEnvFile`.
- RF-13: DONDE un entorno declara `example`, EL SISTEMA DEBERÁ reportar en el ejemplo, línea 1, cada entrada requerida en ese entorno y de fase distinta de `build` cuyo nombre no figura en el ejemplo (o, si el entorno declara `aliasesColumn`, cuando ninguno de sus alias figura), y no exigir las entradas de fase `build` ni las que no son requeridas.
- RF-14: SI una entrada requerida con servicio no tiene mapeo para el entorno o el archivo Compose no se puede parsear, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el entorno y el archivo, sin incluir el texto del Compose.
### env-secrets (H2)
- RF-15: DONDE un entorno declara `example`, EL SISTEMA DEBERÁ reportar en el ejemplo y en la línea del valor cada valor que no está vacío ni empieza por un prefijo de `placeholderPrefixes` y que pertenece a una variable secreta (o a uno de sus alias) sin ser uno de sus marcadores conocidos, o que parece un secreto real (32 caracteres o más, solo caracteres de token, con letras y dígitos) si `detectSecretLikeValues` está activo, sin incluir el valor.
### Común (H1, H2)
- RF-16: SI un archivo o directorio declarado (manifiesto, Compose, ejemplo, espejo, `package.json` de un paquete o un directorio de `sourceDirs` de `env-declared`) no existe en el repo, no está en la lista de archivos de Git, no se puede leer o resuelve fuera del repo, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el archivo y el motivo, sin evaluar reglas.
- RF-17: SI una regla integrada tiene un campo obligatorio ausente o vacío, una clave desconocida, una ruta insegura (absoluta, con `..`, con `\` o con unidad de disco), columnas duplicadas o faltantes (`name`, `required`, `phase`, `secret`, `placeholders`, `service`), una `aliasesColumn` inexistente o nombres de entorno repetidos, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 y listar los errores con su ruta, sin evaluar reglas.
- RF-18: EL SISTEMA DEBERÁ aplicar a las reglas integradas `message`, `hint`, `adr` y `severity` como a las demás (`blocker` por defecto) y terminar con código 1 solo si hay un `blocker`; un hallazgo sin línea propia lleva línea 1.

## Non-functional requirements
- NFR-1: `check` con una regla `workspace-deps` sobre 2 000 archivos TypeScript termina en menos de 10 s en la máquina de desarrollo del dueño [umbral propuesto; se mide con una prueba de humo].
- NFR-2: Los errores de config indican la ruta del campo (por ejemplo `rules[0].environments[1].services`).

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | `packageGroups: ["apps","libs"]` con `apps/web/package.json` y `libs/ui/package.json` | se ejecuta `check` | ambos son paquetes |
| RF-1.E1 | edge | un subdirectorio del grupo sin `package.json` | se ejecuta `check` | se omite sin error |
| RF-1.F1 | failure | un `package.json` directamente en la raíz del grupo | se ejecuta `check` | no es un paquete |
| RF-1.S | n/a — el descubrimiento usa solo rutas que Git ya listó; la lectura confinada se cubre en RF-16.S1 | | | |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | `import … from "@acme/shared/a"` en la línea 2 y `export … from "@acme/shared/b"` en la 3, sin declarar `@acme/shared` (qagate: "reports subpath imports once") | se ejecuta `check` | un solo hallazgo en el archivo y la línea 2 |
| RF-2.E1 | edge | `@acme/shared` declarado en `dependencies`, `devDependencies`, `peerDependencies` u `optionalDependencies` (qagate: "accepts %s") | se ejecuta `check` | sin hallazgo en los cuatro casos |
| RF-2.E2 | edge | `require`, `import()`, `export * from` e `import x = require()` de paquetes internos no declarados (qagate: "finds require, dynamic imports…") | se ejecuta `check` | hallazgos en las líneas 1, 2, 3 y 4 |
| RF-2.E3 | edge | un archivo `unit.spec.ts` que importa un paquete interno no declarado (qagate: "scans … including test imports") | se ejecuta `check` | hallazgo en `unit.spec.ts` |
| RF-2.F1 | failure | imports en comentarios, en cadenas, de paquetes externos y del propio paquete (qagate: "does not treat comments…") | se ejecuta `check` | sin hallazgos |
| RF-2.S | n/a — comparación de nombres de paquete sin permisos | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | `import "@acme/shared/deep/path"` | se ejecuta `check` | se identifica `@acme/shared` |
| RF-3.E1 | edge | `import "shared/helpers"` con un paquete llamado `shared` (qagate: "unscoped") | se ejecuta `check` | se identifica `shared` |
| RF-3.F1 | failure | `import "react"` | se ejecuta `check` | no es interno; sin hallazgo |
| RF-3.S | n/a — comparación de texto sin permisos | | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | un import prohibido en `src/node_modules/lib/index.js` (qagate: "skips generated folders") | se ejecuta `check` | sin hallazgo |
| RF-4.E1 | edge | `excludeDirs: ["generated"]` y un import en `src/generated/x.ts` | se ejecuta `check` | sin hallazgo |
| RF-4.F1 | failure | un archivo `src/node_modules.ts` | se ejecuta `check` | se analiza: solo cuentan los nombres de carpeta |
| RF-4.S | n/a — filtro de rutas sin permisos | | | |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | sin `internalPrefixes` y un paquete llamado `shared` importado sin declarar | se ejecuta `check` | hallazgo |
| RF-5.E1 | edge | `internalPrefixes: ["@acme/"]` y `import "@acme/other"` que no es un paquete del workspace | se ejecuta `check` | hallazgo por el prefijo |
| RF-5.F1 | failure | `import "@other/x"` con el prefijo `@acme/` | se ejecuta `check` | sin hallazgo |
| RF-5.S | n/a — comparación de texto sin permisos | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | ningún paquete en los grupos | se ejecuta `check` | exit 2 indicando que no hay paquetes |
| RF-6.E1 | edge | un grupo que no existe en el repo (qagate: "missing snapshot directory") | se ejecuta `check` | exit 2 con el grupo |
| RF-6.F1 | failure | un `package.json` con texto que no es JSON (qagate: "valid workspace manifest") | se ejecuta `check` | exit 2 con el archivo |
| RF-6.S1 | security | un `package.json` que es un enlace simbólico a un archivo fuera del repo | se ejecuta `check` | exit 2; no se lee el destino |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | lecturas `process.env.NEW_ONE`, `process.env["NEW_TWO"]`, `const { NEW_THREE: renamed } = process.env`, `settings.get<string>("NEW_FOUR")` y `this.settings.getOrThrow("NEW_FIVE")` no declaradas (qagate: "reports process.env dot, bracket…") | se ejecuta `check` | hallazgos en las líneas 1 a 5 |
| RF-7.E1 | edge | la misma variable no declarada leída dos veces en un archivo | se ejecuta `check` | un solo hallazgo para ese archivo y variable |
| RF-7.F1 | failure | `process.env.lower` y `settings.get("nested.key")` | se ejecuta `check` | sin hallazgo (no son nombres en mayúsculas) |
| RF-7.S1 | security | un archivo de código con sintaxis rota | se ejecuta `check` | `parse-error` `blocker` y se sigue |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | lecturas en comentarios, en cadenas, en `src/a.spec.ts`, en `src/node_modules/x/index.js` y `cache.get("UNRELATED")` (qagate: "ignores comments, strings, tests…") | se ejecuta `check` | sin hallazgos |
| RF-8.E1 | edge | un lector configurado con una clave en mayúsculas en una carpeta `fixtures` | se ejecuta `check` | sin hallazgo (carpeta excluida por defecto) |
| RF-8.F1 | failure | una lectura no declarada en `src/api/main.ts` | se ejecuta `check` | hallazgo (no excluida) |
| RF-8.S | n/a — filtro de rutas sin permisos | | | |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | una fila con menos columnas, en la línea 4 del manifiesto (qagate: "reports malformed rows") | se ejecuta `check` | hallazgo en el manifiesto, línea 4 |
| RF-9.E1 | edge | la variable `API_TOKEN` declarada dos veces | se ejecuta `check` | hallazgo del duplicado en la segunda fila |
| RF-9.F1 | failure | requisito, fase, marca de secreto, aplicación o alias inválidos | se ejecuta `check` | un hallazgo por fila inválida y el resto de filas se usan |
| RF-9.S1 | security | una fila mal formada con el texto `sensitive-unexpected-value` | se ejecuta `check` | ninguna salida (texto ni JSON) contiene ese texto |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | un espejo cuyo texto difiere del manifiesto (qagate: "reports a drifted mirror") | se ejecuta `check` | hallazgo en el archivo del espejo, línea 1 |
| RF-10.E1 | edge | el manifiesto con saltos `\r\n` y el espejo con `\n` | se ejecuta `check` | sin hallazgo |
| RF-10.F1 | failure | `exportName` no existe o no es un texto literal | se ejecuta `check` | hallazgo de diferencia |
| RF-10.S1 | security | el espejo contiene `throw Error("DO NOT EXECUTE")` | se ejecuta `check` | no se ejecuta; solo se lee |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | una regla `env-mirror` sin `mirror` | se ejecuta `check` | exit 2 con la ruta del campo |
| RF-11.E1 | edge | una regla `env-declared` sin `mirror` | se ejecuta `check` | se evalúa sin error |
| RF-11.F1 | failure | `mirror.file` que no existe | se ejecuta `check` | exit 2 (RF-16) |
| RF-11.S | n/a — validación de config sin permisos; la lectura confinada se cubre en RF-16.S1 | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | un proyecto con otros nombres de entorno y servicio, alias y espejo literal (qagate: "accepts a different project…") | se ejecuta `check` | sin hallazgos |
| RF-12.H2 | happy | `API_TOKEN` requerida y ausente del servicio `backend-qa` | se ejecuta `check` | hallazgo en el Compose, línea 1 |
| RF-12.E1 | edge | `environment` como mapa con anclas y mezcla `<<`, o como lista, o en formato de flujo (qagate: "supports Compose flow mappings…") | se ejecuta `check` | la variable cuenta como entregada |
| RF-12.E2 | edge | `env_file` no vacío con `allowEnvFile: true`, y sin él (qagate: "env_file presence…") | se ejecuta `check` | cumple con la opción y es hallazgo sin ella |
| RF-12.F1 | failure | `env_file: []` con `allowEnvFile: true` (qagate: "an empty env_file…") | se ejecuta `check` | hallazgo: no sustituye a la entrega |
| RF-12.S | n/a — compara nombres de variables sin permisos; el texto del Compose no se imprime (RF-14.S1) | | | |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | `API_TOKEN` requerida cuyo alias `TOKEN` no está en el ejemplo (qagate: "missing example alias") | se ejecuta `check` | hallazgo en el ejemplo, línea 1 |
| RF-13.E1 | edge | una entrada de fase `build` o con requisito `-` (qagate: "does not require runtime delivery…") | se ejecuta `check` | sin hallazgo de entrega ni de ejemplo |
| RF-13.F1 | failure | un entorno sin `example` | se ejecuta `check` | no se comprueba el ejemplo; sin error |
| RF-13.S | n/a — compara nombres sin permisos | | | |
### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | una entrada requerida con servicio `api` y sin mapeo para el entorno `qa` | se ejecuta `check` | exit 2 con el entorno y el servicio |
| RF-14.E1 | edge | una entrada con servicio `-` | se ejecuta `check` | no se comprueba el Compose para ella |
| RF-14.F1 | failure | un Compose que no se puede parsear (qagate: "rejects malformed YAML") | se ejecuta `check` | exit 2 con "no se pudieron leer los servicios del Compose <archivo>" |
| RF-14.S1 | security | un Compose roto cuyo texto contiene `never-print-this-secret` | se ejecuta `check` | ninguna salida contiene ese texto |
### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | un ejemplo con `export TOKEN="aB3dE5gH7jK9mN1pQ3sT5vX7zA9cE1gH"` en la línea 1 (qagate: "flags real-looking example secrets") | se ejecuta `check` | hallazgo en el ejemplo, línea 1 |
| RF-15.E1 | edge | el valor es un marcador conocido de la variable (`REPLACE_ME`) | se ejecuta `check` | sin hallazgo |
| RF-15.F1 | failure | el valor empieza por un prefijo de `placeholderPrefixes` o está vacío | se ejecuta `check` | sin hallazgo |
| RF-15.S1 | security | el hallazgo del valor secreto | se ejecuta `check` | ninguna salida contiene el valor |
### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | `generated.ts` (espejo) borrado (qagate: "fails closed on missing required files") | se ejecuta `check` | exit 2 con el archivo faltante |
| RF-16.E1 | edge | el ejemplo está en `.gitignore` | se ejecuta `check` | exit 2: no está en la lista de Git |
| RF-16.F1 | failure | un archivo sin permisos de lectura | se ejecuta `check` | exit 2 con el motivo |
| RF-16.S1 | security | el espejo es un enlace simbólico a `/etc/passwd` (qagate: "symbolic link") | se ejecuta `check` | exit 2; no se lee el destino |
### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | las cinco reglas con configuración válida | se ejecuta `check` | se evalúan |
| RF-17.E1 | edge | tres errores a la vez (grupo vacío, columna faltante, clave desconocida) | se ejecuta `check` | exit 2 con los tres y su ruta |
| RF-17.F1 | failure | columnas duplicadas, `name` ausente, `aliasesColumn` inexistente o dos entornos con el mismo nombre (qagate: "validates column names…") | se ejecuta `check` | exit 2 con cada error |
| RF-17.S1 | security | `manifest` o `packageGroups` con `/etc`, `../outside`, `x/../outside`, `C:/outside` o `x\outside` (qagate: "rejects unsafe configuration") | se ejecuta `check` | exit 2 por cada valor |
### RF-18
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-18.H1 | happy | regla con `severity: warn`, `message`, `hint` y `adr` y un hallazgo | se ejecuta `check` | hallazgo `warn` con esos textos y exit 0 |
| RF-18.E1 | edge | regla sin `severity` y un hallazgo sin línea propia | se ejecuta `check` | `blocker`, línea 1 y exit 1 |
| RF-18.F1 | failure | `severity: critical` | se ejecuta `check` | exit 2 con los valores válidos |
| RF-18.S | n/a — la severidad solo clasifica; el control de rebajas llega con HU-3 | | | |

## Out of scope
- `color-tokens` y `specs-guard` (decisión de origen: fase posterior y se queda en qagate); `http` y `e2e` (Probe).
- Migrar qagate a invocar `devbooster check` (BP-41) y borrar sus plugins.
- Cambiar el formato del manifiesto, de Compose o del ejemplo; otros gestores de paquetes distintos de `package.json`.
- Rebajas con motivo, `ignore`, baseline y `--base` (HU-3); config por paquete y presets (HU-4).

## Completion criteria
- Todos los escenarios probados y en verde; `check-scenarios.mjs` sin faltantes; los casos de los dos `.spec.ts` de qagate están portados (cada escenario con "qagate:" tiene su test).
- Demo manual: un monorepo de ejemplo con un paquete que importa otro sin declararlo y un manifiesto de variables con Compose y ejemplo; `check` reporta cada hallazgo con archivo y línea y, al corregirlos, el exit es 0. Se compara el resultado con los plugins de qagate sobre el mismo repo.
- Prueba de humo de NFR-1 registrada.

## Questions and answers
1. ¿Cómo se reparte `env-manifest`? → Cuatro reglas: `env-declared` (lecturas sin declarar y filas del manifiesto), `env-mirror`, `env-delivery` (Compose y ejemplo) y `env-secrets`.
2. ¿Cómo se evita repetir el config común? → Anclas YAML; DevBooster activa las claves de mezcla (`<<`) al leer el YAML.
3. ¿Qué pasa con un archivo faltante o ilegible? → Error de config: exit 2, sin evaluar reglas; un archivo ignorado por Git cuenta como faltante.
4. ¿Idioma de los mensajes y paridad? → Español; paridad por archivo, línea y condición.
5. Heredado de la entrevista: las reglas integradas se declaran como cualquier regla con las claves del plugin de qagate; `line` 1 para los hallazgos sin línea; paridad portando los casos de sus tests.
Interpretaciones a confirmar: (a) los paquetes se descubren con la lista de archivos de Git; (b) las cuatro reglas `env-*` aceptan el mismo conjunto de claves (el de `environment-manifest`) y cada una usa las que necesita, para que el ancla YAML funcione sin errores de claves desconocidas; (c) las filas inválidas del manifiesto solo se reportan en `env-declared`: las demás reglas las ignoran; (d) la lectura de archivos usa el límite de 2 MiB de la historia 002 en lugar de los 10 MiB de qagate; (e) las claves de mezcla `<<` se activan al leer cualquier config, no solo el de las reglas `env-*`; (f) el umbral de NFR-1.

## Open questions
- Ninguna sin resolver; solo las interpretaciones a confirmar listadas arriba.

## Amendments
- AMEND-004-A (2026-11-30, aprobada por el dueño): añadir `src/infrastructure/integrated-review-hardening.test.ts` con tests para las correcciones de la revisión independiente (columna `service` que no es un identificador, rutas no normalizadas, lectura lineal del ejemplo y advertencias de `yaml` como fallo). Solo añade tests; no cambia ningún RF ni escenario existente.

## Delivery evidence
- Base 5a6c2f3; test(red) d2f039c (76 escenarios con test, `check-scenarios.mjs --strict` sin faltantes; los casos de los dos `.spec.ts` de qagate están portados con sus archivos de ejemplo). Rojo ejecutado: 5 suites y 12 tests fallaban antes de la implementación.
- Implementación B1..B6 en 366edf2, 26c1828, 33328de y a2eb6ed. `yarn test`: 28 suites, 306 tests en verde (incluye los de HU-1 a HU-6). `yarn build` sin errores. `check-frozen-tests --base 5a6c2f3 --red d2f039c`: PASS. `check-branch-trace` sobre los archivos de este cambio: PASS.
- Demo manual en un monorepo temporal con las cinco reglas y un ancla YAML (`&env`, `<<: *env`): reporta el import interno sin declarar, la variable leída y no declarada, el espejo desactualizado, la variable que no llega al servicio de Compose y el valor del ejemplo que parece un secreto real, cada uno con archivo y línea y sin mostrar el valor secreto.
- NFR-1: 2 021 archivos TypeScript en 20 paquetes con una regla `workspace-deps` en 0,49 s (umbral propuesto: menos de 10 s).
- Desviación del plan: el puerto de Compose se llama `ComposeParser` y recibe el texto (`parse(text)`); el contexto lo lee y lo pasa. No cambia ningún RF.
- Sin ejecutar: `yarn lint` (config previa rota, diferida), `yarn install` para `yarn.lock`, y la comparación de resultados con los plugins de qagate sobre un repo real, que queda para la prueba del dueño.
- Revisión independiente (2026-11-30, un revisor de solo lectura sobre 5a6c2f3..HEAD, con pruebas contra `dist/` y comparación con los plugins de qagate). Corregido tras verificar cada hallazgo: (media) un valor de la columna `service` del manifiesto podía aparecer en el error de mapeo faltante (INV-6); ahora debe ser un identificador en minúsculas (o `-`) y, si no lo es, la fila es un problema del manifiesto que `env-declared` reporta sin su valor; (media) `sourceDirs: ["./src"]` o `["src/"]` hacía que `workspace-deps` pasara sin analizar nada; ahora el loader rechaza rutas no normalizadas (`.`, `./` inicial, `/` final, `//`); (media) una línea de ejemplo con miles de espacios costaba tiempo cuadrático por una expresión regular heredada de qagate; ahora es un recorrido lineal; (baja) las advertencias de `yaml` (por ejemplo una etiqueta sin resolver) salían por la salida de errores con texto del Compose y el archivo se aceptaba; ahora una advertencia es un fallo genérico, como en qagate. 306 tests siguen en verde y los casos se probaron a mano.
- Tests de estas correcciones añadidos con AMEND-004-A (antes sin test propio).
- Aceptado sin cambio: (media) las filas inválidas del manifiesto solo las reporta `env-declared`; con `env-delivery` o `env-secrets` solos, una fila mal escrita se descarta sin aviso (interpretación (c) de la spec, aprobada); (baja) no se analizan `.mts` ni `.cts` (la spec lista las extensiones y qagate sí las incluye); (baja) `import("pkg").T` en posición de tipo cuenta como import en `workspace-deps`, a diferencia de qagate; un archivo con sintaxis rota se salta en estas reglas y queda su `parse-error`.
