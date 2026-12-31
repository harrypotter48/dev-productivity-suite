# Spec 015 — Los comprobadores de rigorkit pasan a DevBooster
> Status: approved · Tier: feature · DoD: critical · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite, rigorkit
> Origin: none — el dueño pide que el trabajo mecánico lo hagan los scripts de DevBooster y quitar las copias
Artifacts: spec+plan+tasks

## Context and goal
Los tres comprobadores de rigorkit (tests congelados, traza de ramas y escenarios) están repetidos en cada proyecto. Una copia puede quedar atrasada y dar por bueno algo que la versión nueva rechaza. El objetivo es que exista una sola implementación, en DevBooster, que rigorkit la use y que las copias se puedan quitar sin perder cambios.

**Las copias** son cuatro archivos: `check-frozen-tests.mjs`, `check-branch-trace.mjs`, `check-scenarios.mjs` y `factory-checks.mjs` (del que dependen los dos primeros). Están en dos sitios:
- En las carpetas de skills (del proyecto o globales): las publica rigorkit.
- En `specs/scripts/` del proyecto: las copia el agente al preparar el proyecto; la instalación y la actualización de rigorkit no las tocan.

Comportamiento de partida: el de rigorkit en el commit `26326ed` (rama `fix/harness-gaps`, sin publicar a 2026-12-30).

## Users / actors
- El dueño y su equipo, que mantienen proyectos con rigorkit.
- Los agentes que construyen y revisan en esos proyectos.
- El CI de rigorkit y el de los proyectos.

## User stories
- H1: Como desarrollador quiero pedir las tres comprobaciones a DevBooster y obtener el mismo resultado que hoy.
- H2: Como desarrollador quiero que rigorkit use DevBooster y que nunca dé por aprobado algo que no pudo comprobar.
- H3: Como desarrollador quiero quitar las copias sobrantes sin perder cambios míos.

## Acceptance
En un proyecto con DevBooster actualizado, las tres comprobaciones dan el mismo veredicto que la versión de partida, salvo RF-10 y los casos en que aprobaba sin haber revisado (pregunta 10). La limpieza borra, tras confirmar, las copias sin modificar de `specs/scripts/`. Sin DevBooster, rigorkit dice que no pudo comprobar y cómo arreglarlo, y no cuenta como aprobado.

## Invariants
- INV-1: Una comprobación que no pudo correr nunca cuenta como aprobada.
- INV-2: Las tres comprobaciones solo leen: no escriben en el proyecto ni ejecutan código suyo.
- INV-3: DevBooster nunca descarga ni instala una versión de sí mismo.
- INV-4: La limpieza solo borra, y solo con confirmación, archivos de `specs/scripts/` cuyo contenido es el de una versión publicada por rigorkit, sin contar retornos de carro ni espacios al final de línea.
- INV-5: Las respuestas de compatibilidad que DevBooster ya da a rigorkit no cambian.

## Functional requirements (EARS)
### Comprobaciones en DevBooster (H1)
- RF-1: IF un commit posterior al límite cambia un archivo de test declarado en la constitución, THEN THE SYSTEM SHALL fallar y nombrar archivo y commit, salvo que el commit sea un `test(amend)` con una cita existente o cumpla RF-3. Cuenta como cita un `AMEND-<id>` escrito en cualquier archivo bajo `specs/` o junto a la constitución, o un `spec.md#<ancla>` (RF, INV, AMEND o título) escrito en un `spec.md`, ambos tal como estaban en ese commit; un `RF-n` suelto no cuenta.
- RF-2: WHEN se indica el commit `test(red)` aprobado, THE SYSTEM SHALL tomarlo como límite y exigir enmienda a cualquier cambio posterior de tests.
- RF-3: WHEN no se indica el commit aprobado, THE SYSTEM SHALL tomar como límite el `test(red)` más antiguo desde la base y aceptar un `test(red)` posterior solo si en los tests únicamente añade líneas.
- RF-4: IF hay cambios de tests sin confirmar, en el índice, en el árbol de trabajo o sin seguimiento, THEN THE SYSTEM SHALL fallar.
- RF-5: IF una línea añadida de un archivo JavaScript o TypeScript (`js`, `ts`, `jsx`, `tsx`, `cjs`, `mjs`, `cts`, `mts`) abre una rama (`if`, `switch`, `case`, `catch`, `&&`, `||`, `??` o ternario) y ninguna línea no borrada de su bloque del diff cita un escenario `RF-n.<tipo>k` o un `INV-n`, THEN THE SYSTEM SHALL fallar y nombrar archivo y línea. El diff compara la base con el árbol de trabajo y con el índice, con una línea de contexto; un archivo sin seguimiento es un solo bloque.
- RF-6: IF una spec no tiene sección de escenarios, o no tiene ningún RF, o un RF no tiene los cuatro tipos (cada uno con escenarios o con `n/a` y motivo, no ambos), o hay un ID repetido o de un RF inexistente, THEN THE SYSTEM SHALL fallar y decir qué falta.
- RF-7: IF un escenario no manual no tiene un archivo de test con su ID y el ID del cambio, THEN THE SYSTEM SHALL fallar; la única excepción es que, sin nombrar spec ni pedir modo estricto, ningún escenario de un cambio tenga test, y entonces solo avisa.
- RF-8: IF los argumentos no son válidos, o no se puede leer o entender lo que se pide comprobar (incluidas unas rutas de tests ausentes o no admitidas), THEN THE SYSTEM SHALL fallar con el motivo.
- RF-9: THE SYSTEM SHALL admitir los mismos argumentos que hoy (tests: base obligatoria, commit aprobado, raíz y constitución; traza: base o archivo de diff, y raíz; escenarios: specs, carpetas de tests repetibles y modo estricto) y terminar con código 0 si aprueba y 1 si no; cuando la versión fijada o su configuración impiden comprobar, con el mismo código que `check` en ese caso (2).
- RF-10: WHEN se comprueban escenarios sin nombrar specs o carpetas de tests, THE SYSTEM SHALL buscarlas desde la carpeta más cercana que tenga `specs/changes`, subiendo desde la actual hasta la raíz del repositorio; fuera de un repositorio Git, desde la carpeta actual, como hoy.
- RF-11: WHERE el proyecto comprobado fija una versión de DevBooster, THE SYSTEM SHALL comprobar con esa versión, como `check`.
- RF-12: WHEN se pregunta si una comprobación está disponible en un proyecto, THE SYSTEM SHALL responder según la versión que correría en él.

### Uso desde rigorkit (H2)
- RF-13: WHEN el flujo de rigorkit, incluido su CI, necesita una de las tres comprobaciones, THE SYSTEM SHALL pedirla a DevBooster.
- RF-14: IF no hay DevBooster, o la versión que correría no tiene esa comprobación, THEN THE SYSTEM SHALL decir que no se pudo comprobar y cómo arreglarlo: instalar, o subir la versión fijada.
- RF-15: THE SYSTEM SHALL dejar de publicar las copias y de copiarlas a los proyectos; las de las carpetas de skills desaparecen con la actualización normal, que trata las carpetas modificadas como hoy y avisa de las que conservan copias.

### Limpieza de `specs/scripts/`, en rigorkit (H3)
- RF-16: WHEN el dueño pide a rigorkit la limpieza en un proyecto, THE SYSTEM SHALL listar lo que borraría de `specs/scripts/` y lo que conserva, y borrar solo tras confirmación; sin terminal o en modo de prueba no borra.
- RF-17: WHEN una copia de `specs/scripts/` tiene el contenido de alguna versión publicada por rigorkit, sin contar retornos de carro ni espacios al final de línea, THE SYSTEM SHALL ofrecer borrarla.
- RF-18: IF una copia fue modificada o no se puede leer, THEN THE SYSTEM SHALL conservarla, junto con los archivos que necesita o que dependen de ella, y avisar con su ruta.
- RF-19: IF alguna de las tres comprobaciones no está disponible en el proyecto, THEN THE SYSTEM SHALL no borrar nada y decir qué falta.
- RF-20: WHEN la limpieza va a borrar, THE SYSTEM SHALL listar antes de confirmar los archivos con seguimiento, fuera de `specs/archive/`, que nombran una copia, sin editarlos, y advertir que el equipo y el CI necesitarán DevBooster.

## Non-functional requirements
- Elegir la versión añade menos de 200 ms, como en el resto de comandos.
- Los mensajes no muestran variables de entorno ni contenido de los tests.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | ningún test cambiado tras el límite | se comprueba | aprobado |
| RF-1.H2 | happy | `test(amend)` que cita un `AMEND-<id>` o un `spec.md#RF-n` escrito | se comprueba | aprobado y cuenta la enmienda |
| RF-1.E1 | edge | un test se cambia y se revierte en commits posteriores | se comprueba | falla |
| RF-1.F1 | failure | `test(amend)` que cita algo que no está escrito | se comprueba | falla y dice que la enmienda no existe |
| RF-1.F2 | failure | `test(amend)` que solo nombra `RF-n` | se comprueba | falla |
| RF-1.S1 | security | la constitución se relaja después del límite | se comprueba | rigen las rutas de tests del límite |

### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | commit aprobado indicado y sin cambios posteriores | se comprueba | aprobado |
| RF-2.E1 | edge | un `test(red)` posterior que solo añade líneas | se comprueba | falla |
| RF-2.F1 | failure | el commit indicado no es un `test(red)` del cambio | se comprueba | falla |
| RF-2.S1 | security | el valor indicado empieza por `-` o tiene saltos de línea | se comprueba | se rechaza sin pasarlo a Git |
| RF-2.S2 | security | el repositorio muestra firmas y configura su propio programa de firma | se comprueba | no ejecuta ese programa y el veredicto no cambia |

### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | dos `test(red)`, el segundo solo añade tests | se comprueba sin commit indicado | aprobado |
| RF-3.E1 | edge | el segundo solo cambia espacios al final de línea | se comprueba | aprobado |
| RF-3.F1 | failure | el segundo borra o reemplaza una línea de test | se comprueba | falla |
| RF-3.F2 | failure | no hay ningún `test(red)` desde la base | se comprueba | falla |
| RF-3.S1 | security | la base indicada no es antecesora del estado actual | se comprueba | falla |

### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | cambios sin confirmar fuera de las rutas de tests | se comprueba | aprobado |
| RF-4.E1 | edge | un test nuevo sin seguimiento | se comprueba | falla |
| RF-4.F1 | failure | un test cambiado en el índice y restaurado en el árbol | se comprueba | falla |
| RF-4.F2 | failure | un test renombrado y sin confirmar | se comprueba | falla y nombra el test |
| RF-4.S | n/a — no hay usuarios ni permisos: solo lee el repositorio propio | | | |

### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | rama nueva citada con `RF-2.H1` en una línea de contexto de su bloque | se comprueba la traza | aprobado |
| RF-5.E1 | edge | `if` dentro de un texto o un comentario | se comprueba | no cuenta como rama |
| RF-5.E2 | edge | `for`, `while` o `else` nuevos sin cita | se comprueba | no cuentan como rama |
| RF-5.E3 | edge | archivo nuevo sin seguimiento con una rama sin cita | se comprueba | falla |
| RF-5.F1 | failure | rama preparada en el índice y restaurada en el árbol | se comprueba | falla |
| RF-5.E4 | edge | Git con color o el archivo marcado sin diff | se comprueba | evalúa las ramas igual |
| RF-5.S1 | security | archivo sin seguimiento que es un enlace hacia fuera del repositorio | se comprueba | falla sin mostrar su contenido |

### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | cada RF con los cuatro tipos, o el que falta justificado | se comprueba la spec | aprobado |
| RF-6.E1 | edge | encabezado `## Escenarios de prueba` | se comprueba | se reconoce igual |
| RF-6.F1 | failure | un ID repetido, o de un RF que no existe | se comprueba | falla y lo nombra |
| RF-6.F2 | failure | sin sección de escenarios o sin ningún RF | se comprueba | falla |
| RF-6.F3 | failure | un tipo marcado como no aplicable sin motivo, o además con escenarios | se comprueba | falla |
| RF-6.S | n/a — solo lee texto de la spec | | | |

### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | cada escenario con su test | se nombra la spec | aprobado |
| RF-7.E1 | edge | sin nombrar spec y un cambio sin ningún test | se comprueban todas | avisa y aprueba |
| RF-7.E2 | edge | sin nombrar spec y un cambio con solo parte de sus tests | se comprueban todas | falla |
| RF-7.F1 | failure | un test con el ID del escenario y el de otro cambio | se nombra la spec | falla |
| RF-7.S | n/a — solo lee archivos del repositorio propio | | | |

### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | se pide la ayuda de una comprobación | se ejecuta | muestra el uso y no comprueba |
| RF-8.E1 | edge | un argumento repetido en tests o traza | se ejecuta | falla |
| RF-8.F1 | failure | la carpeta no es un repositorio Git, en tests o en traza por base | se ejecuta | falla con el motivo |
| RF-8.F2 | failure | la constitución no declara rutas de tests, o una no está admitida | se comprueban tests | falla |
| RF-8.F3 | failure | el archivo de diff no es un diff | se comprueba la traza | falla |
| RF-8.F4 | failure | una carpeta de tests indicada no existe | se comprueban escenarios | falla y la nombra |
| RF-8.S1 | security | la constitución indicada está fuera del repositorio o es un enlace | se comprueban tests | se rechaza |

### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | varias carpetas de tests y varias specs | se comprueban escenarios | se aceptan y aprueba con 0 |
| RF-9.E1 | edge | traza de un archivo de diff fuera de un repositorio | se comprueba | se evalúa el diff |
| RF-9.F1 | failure | se dan a la vez una base y un archivo de diff | se comprueba la traza | falla con 1 |
| RF-9.S | n/a — no cambia lo que se puede leer, cubierto por RF-8.S1 | | | |

### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | specs y tests completos, lanzado desde una subcarpeta | se comprueban escenarios | las encuentra y aprueba |
| RF-10.E1 | edge | el proyecto no tiene cambios activos | se comprueba | dice que no hay nada que revisar y aprueba |
| RF-10.E2 | edge | carpeta sin repositorio Git | se comprueba | busca desde la carpeta actual |
| RF-10.E3 | edge | un paquete con sus propias specs, lanzado desde él | se comprueba | revisa las del paquete |
| RF-10.F1 | failure | desde una subcarpeta, con un escenario sin test | se comprueba | falla |
| RF-10.S | n/a — no sale del repositorio propio | | | |

### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | proyecto que fija una versión instalada con comprobadores | se comprueba | corre la fijada |
| RF-11.E1 | edge | proyecto sin versión fijada | se comprueba | corre la invocada |
| RF-11.E2 | edge | se comprueba otro proyecto indicando su raíz | se comprueba | rige la versión fijada por ese proyecto |
| RF-11.F1 | failure | la versión fijada no está instalada | se comprueba | termina con 2 y da el comando para instalarla |
| RF-11.F2 | failure | la configuración del proyecto no se puede leer | se comprueba | no aprueba |
| RF-11.S1 | security | el valor de la versión es una ruta | se comprueba | falla sin ejecutar nada |

### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | la versión que correría tiene la comprobación | se pregunta | responde que sí |
| RF-12.E1 | edge | la invocada la tiene y la fijada por el proyecto no | se pregunta | responde que no |
| RF-12.E2 | edge | la versión fijada no está instalada | se pregunta | responde que no |
| RF-12.F1 | failure | se pregunta por un nombre que no existe | se pregunta | responde que no |
| RF-12.S | n/a — la pregunta no ejecuta nada del proyecto, cubierto por RF-11.S1 | | | |

### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | proyecto con DevBooster al día | rigorkit pide las tres comprobaciones | las responde DevBooster |
| RF-13.H2 | happy | CI de rigorkit | verifica la cobertura de escenarios | usa una versión de DevBooster instalada de forma explícita |
| RF-13.E1 | edge | el proyecto conserva una copia modificada | rigorkit pide la comprobación | la responde DevBooster |
| RF-13.F1 | failure | la comprobación encuentra un incumplimiento | rigorkit la pide | el flujo se detiene con ese resultado |
| RF-13.S | n/a — no cambia quién puede pedir una comprobación | | | |

### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | máquina sin DevBooster | rigorkit pide una comprobación | dice que no se pudo comprobar y cómo instalar |
| RF-14.E1 | edge | DevBooster antiguo o versión fijada antigua | se pide | dice que hay que actualizar o subir la fijada |
| RF-14.F1 | failure | DevBooster termina con un error ajeno a la comprobación | se pide | no cuenta como aprobado |
| RF-14.E2 | edge | instalación por defecto de DevBooster desde rigorkit | se instala o actualiza | queda 2.1.0 o posterior, con las tres comprobaciones; una versión sin ellas no se instala |
| RF-14.E3 | edge | tiene guardada una versión mayor anterior a la mínima | rigorkit actualiza | pasa a la mayor de la mínima y la recuerda |
| RF-14.S1 | security | un archivo del proyecto llamado `devbooster` en la carpeta actual | se pide | no se ejecuta |

### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | instalación nueva y proyecto recién preparado | se revisan sus archivos | no hay ninguna de las cuatro copias |
| RF-15.E1 | edge | carpeta de skill sin modificar de una versión anterior | se actualiza | sus copias desaparecen |
| RF-15.F1 | failure | carpeta de skill modificada por el dueño | se actualiza | se trata como hoy, no pierde sus cambios y se avisa de que conserva copias |
| RF-15.S | n/a — no añade escrituras fuera de las que ya hace la instalación | | | |

### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | copias sin modificar | se pide la limpieza y se confirma | se borran |
| RF-16.E1 | edge | modo de prueba | se pide | lista y no borra |
| RF-16.E2 | edge | se pide dos veces | segunda vez | no hay nada que borrar y no falla |
| RF-16.F1 | failure | se responde que no, o no hay terminal | se pide | no borra nada |
| RF-16.S1 | security | una copia o su carpeta es un enlace hacia fuera del proyecto | se pide | no borra el destino |
| RF-16.E3 | edge | repositorio con paquetes que tienen sus copias | se pide desde un paquete o nombrándolo | limpia la carpeta más cercana con copias; las demás quedan |

### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | copia igual a la última publicada | limpieza | se ofrece borrarla |
| RF-17.E1 | edge | copia sin tocar de una versión anterior | limpieza | se ofrece borrarla |
| RF-17.E2 | edge | copia que solo difiere en finales de línea | limpieza | se ofrece borrarla |
| RF-17.F1 | failure | no se puede saber qué versiones se publicaron | limpieza | no borra nada y lo dice |
| RF-17.S | n/a — cubierto por INV-4 y RF-16.S1 | | | |

### RF-18
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-18.H1 | happy | `check-scenarios.mjs` con una línea añadida | limpieza | se conserva, se avisa y las demás se ofrecen |
| RF-18.E1 | edge | solo `factory-checks.mjs` modificado | limpieza | se conservan también los dos que lo usan |
| RF-18.E2 | edge | solo uno de los dos que usan `factory-checks.mjs` modificado | limpieza | se conserva también `factory-checks.mjs` |
| RF-18.F1 | failure | una copia no se puede leer o borrar | limpieza | avisa y no informa de que quedó limpio |
| RF-18.S | n/a — no borra lo modificado | | | |

### RF-19
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-19.H1 | happy | DevBooster ausente | limpieza | no borra y dice qué instalar |
| RF-19.E1 | edge | DevBooster se instala y se vuelve a pedir | limpieza | se ofrece borrar |
| RF-19.F1 | failure | la pregunta de disponibilidad responde con error | limpieza | se trata como no disponible |
| RF-19.S | n/a — no borra nada | | | |

### RF-20
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-20.H1 | happy | una plantilla del proyecto nombra una copia | limpieza | se lista antes de confirmar y no se edita |
| RF-20.E1 | edge | solo la nombra un archivo de `specs/archive/` | limpieza | no se lista |
| RF-20.E2 | edge | un archivo de la raíz nombra la copia de un paquete | limpieza en el paquete | se busca en todo el repositorio y se lista |
| RF-20.F1 | failure | el proyecto no es un repositorio Git | limpieza | dice que no pudo buscar referencias antes de confirmar |
| RF-20.S | n/a — solo lee | | | |

## Out of scope
- Resumir tests y errores (`test-summary`, `first-error`) y el resto de scripts de rigorkit.
- Endurecer las comprobaciones, salvo RF-10 y los cuatro casos de la pregunta 10. Queda anotado: sin indicar el commit aprobado, añadir líneas a un test puede anularlo; y una cita prueba que lo citado existe, no que el dueño aprobó la enmienda.
- Borrar copias de forma automática al actualizar.
- Publicar DevBooster o rigorkit: cada publicación se pide aparte.
- Cambiar el CI de los proyectos.

## Completion criteria
- Todos los escenarios con test en verde; `check-scenarios` sin faltantes.
- Los casos de los tests actuales de rigorkit sobre tests congelados y traza pasan en DevBooster.
- La versión de DevBooster con las comprobaciones se publica antes que la de rigorkit que las exige.
- Demostración: en un proyecto existente, la limpieza quita las copias y DevBooster detecta un test alterado.
- Crítico: regresión sobre la limpieza (modificada, enlace, sin DevBooster, sin confirmación).

## Questions and answers
1. ¿Qué entra? → Solo tests congelados, traza y escenarios.
2. ¿Sin DevBooster o con uno antiguo? → Detenerse y avisar; rigorkit no guarda copia de respaldo.
3. ¿Versión fijada? → Se respeta; un arreglo llega al subirla.
4. ¿Quién borra las copias? → Respondido primero «rigorkit al actualizar» sobre una premisa falsa; sustituida por la 7.
5. ¿Endurecer al migrar? → No: mismo comportamiento que la versión corregida.
6. ¿Borrar sin DevBooster disponible? → No: las de `specs/scripts/` se dejan.
7. ¿Cómo se quitan las de `specs/scripts/`? → Con una limpieza que el dueño pide en el proyecto y confirma. Las de las carpetas de skills desaparecen al dejar de publicarse.
8. ¿Escenarios desde una subcarpeta? → Se corrige: se busca desde la raíz. (Sustituida por la 11.)
9. ¿A quién pertenece la limpieza? → A rigorkit.
10. ¿Se corrigen los cuatro casos en que se aprobaba sin revisar (renombrado sin confirmar, Git con color, archivo que no es un diff, carpeta de tests inexistente)? → Sí, en este cambio.
11. ¿Cómo se busca en un repositorio con varios paquetes? → Desde la carpeta más cercana con specs.
12. ¿Qué limpia en un repositorio con varios paquetes? → La carpeta más cercana con copias, desde la indicada hasta la raíz; se ejecuta una vez por paquete.

## Open questions
Ninguna.

## Delivery evidence
Ver «Verificación del cambio completo» en `tasks.md`. Aceptada por el dueño el 2026-12-30 («Aceptar y archivar») con `Validation: pending`: CI de rigorkit sin ejecutar hasta publicar DevBooster 2.1.0; lint y build sin repetir tras las últimas correcciones.

## Approval
Aprobada por el dueño el 2026-12-30 («Aprobar spec»).

## Clarification — 015, round 1 (2026-12-30) · Verdict: not ready
Revisión independiente: 6 altos, 4 medios, 2 bajos. Corregido en este texto: reglas de RF-1, RF-5 y RF-7 frente al comportamiento actual; argumentos, códigos de salida y fallos cerrados omitidos; definición de las copias y de sus sitios; INV-4 e INV-5; versión fijada. Decididos por el dueño: 7 y 8.

## Clarification — 015, round 2 (2026-12-30) · Verdict: ready for plan
Revisión independiente: 0 altos, 3 medios, 3 bajos. Corregidos los seis: dueño de la limpieza (9), código de salida con versión fijada, carpeta sin Git, alcance de la limpieza, redacción de RF-6 y aviso de carpetas modificadas. Las correcciones las revisó el autor, sin una tercera revisión independiente.

## Change — 2026-12-30, tras revisar B1
RF-10 cambiado (pregunta 11) y escenarios RF-4.F2, RF-5.E4, RF-8.F3, RF-8.F4 y RF-10.E3 añadidos (pregunta 10). Decidido por el dueño en la conversación; sin nueva ronda independiente de clarificación.

## Change — 2026-12-30, tras revisar B4
La limpieza alcanza a los paquetes de un monorepo (pregunta 12); escenarios RF-16.E3 y RF-20.E2. Decidido por el dueño en la conversación; sin nueva ronda independiente de clarificación.

## Change — 2026-12-30, tras verificar el cambio completo
Escenario RF-2.S2 (un repositorio que muestra firmas no ejecuta su programa ni cambia el veredicto). Decidido por el dueño en la conversación («Los cuatro»); sin nueva ronda independiente de clarificación.

## Change — 2026-12-30, instalación por defecto
rigorkit instala por defecto DevBooster 2.1.0 (major 2); escenarios RF-14.E2 y RF-14.E3. Decidido por el dueño en la conversación; sin nueva ronda independiente de clarificación.
