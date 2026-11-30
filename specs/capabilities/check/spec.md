# Capability — check (comprobación mecánica de reglas)
Estado actual del comando `devbooster check` tras el cambio 001-devbooster-check-core (archivo: `specs/archive/001-devbooster-check-core/`). Reglas existentes: `file-naming` (cambio 001), `folder-structure` e `import-boundaries` (cambio 002), `forbidden-code` y `required-code` (cambio 003). Los numerales RF-n e INV-n se repiten entre cambios; cada sección dice a cuál pertenece. Pendiente en el roadmap: HU-3, HU-4 y HU-5.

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
