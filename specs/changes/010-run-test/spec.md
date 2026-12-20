# Spec 010 — `devbooster run test`
> Status: approved · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: HU-10 — ejecución mecánica con salida breve para Rigorkit.
> Departamento: Understand · `.rigorkit/project.yaml`: esquema 1, lane `software`, blob `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`.

## Contexto y aceptación

Como dueño del proyecto quiero declarar el comando de pruebas en `.devbooster/config.yaml`. Como consumidor de DevBooster, Rigorkit necesita detectar `run`, leer una respuesta breve y poder consultar el log completo cuando requiera más detalle. La referencia para la captura y el filtrado es `packs/core/scripts/test-summary` de Rigorkit.

## Invariantes

- INV-1: Solo se ejecuta el comando de `test` declarado explícitamente por el proyecto. Puede invocar un script de `package.json` o un runner de otro ecosistema.
- INV-2: DevBooster conserva el código de salida del comando. `ok` requiere exit 0.
- INV-3: El log de cada ejecución conserva completos stdout y stderr, independientemente del filtrado de terminal.

## Requisitos funcionales

- RF-1: Cuando el usuario invoca `devbooster run test`, DevBooster lee el comando de `.devbooster/config.yaml`, lo ejecuta y guarda el log. Si falta la declaración, falla con un mensaje que identifica la tarea y el archivo de configuración.
- RF-2: Si el comando sale con 0, DevBooster imprime una línea con tarea, conteo de pruebas aprobadas y duración cuando el runner informa el conteo, por ejemplo `ok test · 128 passed · 4.2s`.
- RF-3: Si el comando sale con un código distinto de 0, DevBooster imprime hasta 40 líneas de los primeros errores, sin ANSI ni duplicados, seguidas de la ruta del log y `exit <código>`. Reconoce diagnósticos de Jest, Vitest, pytest, Go, Cargo, tsc y ESLint cuando aparecen en la salida de `test`. Aplica un filtro genérico por líneas de error a la salida sin formato reconocido.
- RF-4: Cuando el usuario invoca `devbooster supports run`, DevBooster devuelve `devbooster-supports-v1` y exit 0, aun en un proyecto sin `test` configurado. Rigorkit puede recurrir a su `test-summary` si la versión instalada carece de `run`.

## Escenarios de prueba

| ID | Tipo | Dado | Al invocar | Resultado |
|---|---|---|---|---|
| RF-1.H1 | éxito | `test` declara una invocación de un script existente | `run test` | Ejecuta la invocación declarada y conserva stdout y stderr |
| RF-1.E1 | borde | Solo existe `scripts.test` en `package.json` | `run test` | Falla de forma clara sin iniciar un proceso |
| RF-1.F1 | fallo | El comando declarado no puede iniciarse | `run test` | Sale con error e indica la causa |
| RF-1.S1 | seguridad | Hay otro script en `package.json` | `run <otro>` | Rechaza la tarea sin ejecutar el script |
| RF-2.H1 | éxito | El runner informa 128 aprobadas y sale con 0 | `run test` | Una línea con `ok test`, `128 passed` y duración |
| RF-2.E1 | borde | El runner informa 0 aprobadas y sale con 0 | `run test` | Una línea con `0 passed` y duración |
| RF-2.F1 | fallo | La salida contiene un conteo pero el exit es 7 | `run test` | Exit 7, sin línea de éxito |
| RF-3.H1 | éxito | Un runner reconocido emite diagnósticos y sale con 7 | `run test` | Diagnósticos del runner, ruta del log y `exit 7` |
| RF-3.E1 | borde | Hay más de 40 errores distintos, con ANSI y repeticiones | `run test` | Los primeros 40 errores únicos en texto limpio y log completo |
| RF-3.F1 | fallo | Un runner desconocido emite líneas de error y sale con 3 | `run test` | Resumen genérico, ruta del log y `exit 3` |
| RF-4.H1 | éxito | Una versión incluye `run` | `supports run` | Handshake exacto y exit 0 |
| RF-4.E1 | borde | El proyecto carece de configuración de `test` | `supports run` | El mismo handshake y exit 0 |
| RF-2.S | n/a — RF-1.S1 cubre el acceso a tareas | | | |
| RF-3.S | n/a — RF-3.E1 cubre el filtrado ANSI y el límite de la salida | | | |
| RF-4.F1 | fallo [manual] | La versión instalada carece de `run` | `supports run` | Sin handshake, queda disponible el fallback de Rigorkit |
| RF-4.S | n/a — el handshake consulta una constante sin ejecutar tareas | | | |

## Fuera de alcance

`build`, `lint`, `typecheck` y cambios en Rigorkit.

## Enmiendas

### AMEND-CHECK-NO-RULES

> Departamento Build · Enmienda y plan aprobados por el owner · Configuración Rigorkit `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`.

Esta enmienda reemplaza la expectativa de error por lista vacía del escenario [006 RF-7.F1](../../archive/006-check-presets/spec.md#test-scenarios) y el caso D5 del cargador de 001.

- Un archivo de proyecto válido con `schema: 1` puede omitir `rules` o declarar `rules: []`. Esto incluye configuraciones que solo declaran tareas en `run`.
- Si el conjunto de ámbitos evaluados carece de reglas tras resolver los presets, `check` sale con código 0. La salida de texto indica `Sin reglas configuradas.` y el JSON conserva el formato de hallazgos vacíos y resumen en cero.
- Si hay reglas heredadas o definidas en otro ámbito evaluado, se aplican normalmente. Un archivo ausente, un valor de `rules` que no sea lista y un preset inválido siguen siendo errores.

**Plan.** Cambiar el esquema del documento de proyecto, normalizar listas omitidas en el cargador directo y en el resolver y conservar las restricciones del lector de presets. En la consulta de `check`, identificar si los ámbitos evaluados carecen de reglas y usar ese dato en la salida de texto.

**Verificación.** Enmendar solo las dos expectativas congeladas que exigían error con `rules: []`, en un commit `test(amend)` autorizado aparte. Cubrir archivo de solo `run`, lista vacía, preset heredado, reglas de tipo inválido y salida de texto y JSON. Ejecutar las suites acotadas de configuración y `check`.

## Decisiones y pendientes

- Confirmado por el owner: los comandos se declaran en `.devbooster/config.yaml`.
- El owner aprobó avanzar al diseño. El plan propone la sintaxis, el directorio de ejecución, el manejo del log, el éxito sin conteo y los códigos de error del ejecutor.
- Siguiente gate: aprobación del plan y las tareas. Pruebas y código pendientes.
