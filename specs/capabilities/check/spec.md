# Capability — check (comprobación mecánica de reglas)
Estado actual del comando `devbooster check` tras el cambio 001-devbooster-check-core (archivo: `specs/archive/001-devbooster-check-core/`). Solo la regla `file-naming` existe; los demás tipos están en el roadmap (HU-2 a HU-5).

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
