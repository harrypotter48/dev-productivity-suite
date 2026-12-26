# Capability — check (comprobación mecánica de reglas)
Estado actual del comando `devbooster check` tras el cambio 001-devbooster-check-core (archivo: `specs/archive/001-devbooster-check-core/`). Reglas existentes: `file-naming` (cambio 001), `folder-structure` e `import-boundaries` (cambio 002), `forbidden-code` y `required-code` (cambio 003), `workspace-deps`, `env-declared`, `env-mirror`, `env-delivery` y `env-secrets` (cambio 004). Los numerales RF-n e INV-n se repiten entre cambios; cada sección dice a cuál pertenece. Adopción en el cambio 005. Monorepo, presets y comandos de descubrimiento en el cambio 006.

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

---

# Reglas de estructura y mensajes (cambio 002-check-structure-rules)
Archivo: `specs/archive/002-check-structure-rules/`.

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

---

# Reglas de código (cambio 003-check-code-rules)
Archivo: `specs/archive/003-check-code-rules/`. Límites conocidos: los nombres se comparan por su texto escrito (sin seguir alias de variables ni `window.console`); `export =` y los exports dentro de `export namespace` no se miran; los exports de tipo cuentan como nombres en `require.exports`; una cadena de unos 2 000 accesos o más termina como `parse-error`.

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

---

# Reglas integradas (cambio 004-check-integrated-rules)
Archivo: `specs/archive/004-check-integrated-rules/`. Límites conocidos: las filas inválidas del manifiesto solo las reporta `env-declared`; no se analizan `.mts` ni `.cts`; `import("pkg").T` en posición de tipo cuenta como import; un archivo con sintaxis rota se salta en estas reglas y queda su `parse-error`; la columna `service` del manifiesto debe ser un identificador en minúsculas o `-`; las claves de mezcla `<<` están activas al leer cualquier config.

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

---

# Adopción en proyectos existentes (cambio 005-check-adoption)
Archivo: `specs/archive/005-check-adoption/`. Límites conocidos: un archivo borrado, o un cambio en un archivo del que depende otro (por ejemplo el manifiesto frente al espejo), no hace "introducido" un hallazgo de carpeta o de archivo, así que `--base` no bloquea esa regresión; un archivo renombrado cuenta como nuevo por su nombre nuevo; `until` se compara con la fecha local; con `--base` y `--changed` combinados primero se marca y luego se filtra. Cambio de contrato: una `severity: warn` o `info` sin `reason` es exit 2.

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

---

# Monorepo, presets y comandos de descubrimiento (cambio 006-check-presets)
Archivo: `specs/archive/006-check-presets/`. Límites conocidos: `extends` de un config se resuelve desde el directorio del config y los presets desde el suyo (aclarado en 008); los errores de validación son `archivo: regla id (capa).campo`, no `rules[i].campo` (formato mantenido en 008); `test-rules` avisa de las reglas `off` con casos y `config` etiqueta una rebaja heredada con la capa que la declaró (008); `tests` no se hereda entre capas. Comandos nuevos: `config`, `list rules`, `explain`, `test-rules` y la opción `check --package`.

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
- Reglas vacías (010, AMEND-CHECK-NO-RULES): un config con `schema: 1` puede omitir `rules` o declarar `rules: []`. SI los ámbitos evaluados no tienen reglas tras resolver presets, `check` sale con 0; en texto imprime `Sin reglas configuradas.` y en JSON hallazgos vacíos y resumen en cero.
### extends y presets (H2)
- RF-8: CUANDO un config declara `extends` (un texto o una lista), EL SISTEMA DEBERÁ resolver cada referencia en orden, de modo que las reglas de una referencia posterior sustituyan por `id` a las de las anteriores y las del propio config sustituyan a todas; SI hay un ciclo o más de 5 niveles, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
- RF-9: EL SISTEMA DEBERÁ aceptar como referencia un preset integrado (`devbooster:<nombre>`) o una ruta relativa a un archivo YAML versionado dentro del repo, resuelta desde el directorio del config que la declara (la de un preset, desde el directorio del preset); un preset solo puede contener `schema`, `rules` y `extends`, y SI la ruta sale del repo, no está en Git, es un enlace simbólico que sale o el archivo tiene otras claves, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
- RF-10: SI una regla de un preset declara una severidad menor que `blocker` sin `reason`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el preset; el aviso `downgrade` de una regla heredada indica la capa de la que viene.
- RF-11 (quedó atrás: los presets actuales son `next`, `react` y `nest` desde 013, sin archivar; la disposición de `next` y `react` está en la sección 014): EL SISTEMA DEBERÁ ofrecer los presets integrados `devbooster:react`, `devbooster:react-next` y `devbooster:react-vite`, cada uno con una regla de estructura de su plantilla en `blocker` (`react-structure`, `react-next-structure`, `react-vite-structure`) que exige los archivos de entrada que `devbooster create` genera, y un proyecto generado con una plantilla DEBERÁ pasar `check` con su preset.
- RF-12: SI una referencia `devbooster:<nombre>` no existe, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 listando los presets disponibles.
### Versión (H1)
- RF-13 (ampliado por 014, ver «Versión fijada»): CUANDO el config de la raíz declara `version` (igual a `X.Y.Z`, `^X.Y.Z`, `~X.Y.Z` o `>=X.Y.Z`), EL SISTEMA DEBERÁ terminar con código 2 indicando la versión pedida y la que se ejecuta si esta no la cumple, o si el valor es inválido; SI `version` aparece en un config que no es el de la raíz o en un preset, ENTONCES EL SISTEMA DEBERÁ terminar con código 2.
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

---

# Deuda de `check` (cambio 008-check-debt)
Archivo: `specs/archive/008-check-debt/`. Cierra cuatro deudas diferidas de 005 y 006; los RF siguientes se suman a los anteriores.

## Invariants
- INV-1: Sin archivos borrados, `check` produce la misma salida y el mismo código de salida que antes.
- INV-5: Un archivo borrado nunca tiene hallazgos propios; solo afecta a los hallazgos de su carpeta.

## Functional requirements (EARS)
### Borrados en `--base` y `--changed` (H5)
- RF-10: EL SISTEMA DEBERÁ incluir en el resultado del puerto de cambios las rutas borradas desde el ancestro común (un renombrado es el borrado de la ruta vieja y el cambio de la nueva), marcadas como borradas y sin líneas añadidas.
- RF-11: CUANDO un archivo borrado estaba bajo una carpeta con un hallazgo de carpeta o de archivo, EL SISTEMA DEBERÁ considerar introducido ese hallazgo; si es `blocker`, bloquea.
- RF-12: MIENTRAS un archivo está borrado, EL SISTEMA DEBERÁ no generar hallazgos propios para él ni marcarlo introducido por línea.
- RF-13: CUANDO se usa `--changed`, EL SISTEMA DEBERÁ contar como cambiada una carpeta cuando se borró algún archivo bajo ella.
### `test-rules` y `config` (H3, H4)
- RF-8: CUANDO `test-rules` encuentra una regla `off` con `tests`, EL SISTEMA DEBERÁ imprimir un aviso con su id y el número de casos, indicando que no se ejecutaron (en `--format json`, un campo `notices` solo cuando hay avisos), sin cambiar el código de salida.
- RF-9: CUANDO `config` muestra una regla heredada rebajada, EL SISTEMA DEBERÁ etiquetarla con la capa que declaró la rebaja (`severity` o `reason`), no con la capa que la pisó después; los avisos `downgrade`, `expired` y `ready-to-raise` usan la misma etiqueta.
### Herramientas (H1, H2)
- El lint (`yarn lint`) corre en el CI antes del build; `code context` y `git compact` se declaran en commander solo para `--help` y los atiende `main` (HW-01 resuelto).
Límites conocidos: `devbooster --opción code context`, si llegara a commander sin pasar por `main`, termina con 0 en silencio (el CLI no tiene opciones globales).

# Convenciones de frontend y versión fijada (cambio 014-convenciones-frontend)
Archivo: `specs/archive/014-convenciones-frontend/`. Sin publicar a 2026-12-25 (sale con la 2.0.0). Límites aceptados: HW-03.

## Invariants
- INV-1: DevBooster nunca descarga ni instala una versión de sí mismo.
- INV-2: Solo se ejecutan versiones ya instaladas; nada del contenido de un proyecto indica una ruta o un programa a ejecutar.
- INV-3: No se añaden tipos de regla a `check`; las convenciones son datos de los presets.
- INV-4: El preset y la plantilla `nest` no cambian.
- INV-5: Un proyecto sigue pudiendo rebajar o apagar una regla de un preset con su motivo.

## Functional requirements (EARS)
### Reglas de los presets `next` y `react`
- RF-3: SI hay archivos en `src/components/`, `src/pages/`, `src/hooks/` o `src/stores/`, ENTONCES `check` DEBERÁ bloquear.
- RF-4: SI una carpeta dentro de `src/presentation/pages/` no se llama `<X>Page` o no tiene `index.tsx`, o hay un archivo suelto en `pages/`, ENTONCES `check` DEBERÁ bloquear.
- RF-5: SI una carpeta de componente no está en PascalCase o no tiene `index.tsx`, o hay un archivo `.tsx` suelto en una carpeta `components/`, ENTONCES `check` DEBERÁ bloquear.
- RF-6: SI un archivo de una carpeta `hooks/`, `types/`, `constants/`, `helpers/` o `stores/` de `src/presentation/` no termina en `.hook`, `.type`, `.constant`, `.helper` o `.store` según su carpeta, ENTONCES `check` DEBERÁ bloquear; se admite `index.ts`.
- RF-7: SI un archivo de `src/presentation/` cuyo nombre empieza por `use` seguido de mayúscula no termina en `.hook`, ENTONCES `check` DEBERÁ bloquear.
- RF-8: SI hay una carpeta `entities/` bajo `src/presentation/`, ENTONCES `check` DEBERÁ bloquear.
- RF-9: SI en `next` un `app/**/page.tsx` no importa una página de `src/presentation/pages/`, o importa componentes, hooks, stores o `shared`, ENTONCES `check` DEBERÁ bloquear. En un paquete, el `tsconfig.json` se busca y se extiende como en el repositorio, y un alias que sale del paquete cuenta como su paquete.

### Versión fijada
- RF-11: CUANDO se ejecuta `check`, `run`, `config`, `explain` o `test-rules` en un proyecto que fija una versión instalada, EL SISTEMA DEBERÁ ejecutar esa versión con los mismos argumentos y devolver su salida y su código de salida.
- RF-12: SI no hay instalada ninguna versión que cumpla la fijada, ENTONCES EL SISTEMA DEBERÁ fallar sin ejecutar el comando, y nombrar la versión y el comando para instalarla.
- RF-13: SI el proyecto no fija versión, ENTONCES EL SISTEMA DEBERÁ usar la versión que se invocó.
- RF-14: DONDE el proyecto declara un rango de versiones, EL SISTEMA DEBERÁ usar la invocada si lo cumple y, si no, la más alta instalada que lo cumpla.
- RF-15: SI el valor de la versión no es una versión ni un rango admitido, ENTONCES EL SISTEMA DEBERÁ fallar y nombrarlo sin ejecutar ninguna otra versión.

## Non-functional requirements
- Elegir la versión añade menos de 200 ms a un comando.
- Los mensajes no muestran variables de entorno.
