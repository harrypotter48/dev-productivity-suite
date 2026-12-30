# Tasks — 015-comprobadores-en-devbooster

## Resume state
Stage: Build · Approvals: spec, plan y tareas aprobados 2026-12-30; cambios de la spec (preguntas 10 y 11) decididos 2026-12-30.
Authorized blocks: B1, B2, B3, B4 · Current block: B4 · Current task: ninguna pendiente; falta el commit de B4 en rigorkit.
Pending/blockers: sin cerrar, a sabiendas: filtros `clean` de Git siguen corriendo en el diff, Git refresca su caché de índice al comparar, `verify scenarios` con rutas de otro proyecto usa la versión de la carpeta actual, ningún test ejecuta `main.ts`; de B1, tres huecos heredados. De B3: sin Git, con HOME como repositorio y desde una subcarpeta, un `devbooster` de otra carpeta del proyecto puede ejecutarse; `lib/devbooster.sh` sigue con major 1 y mínimo 1.1.0 (decisión del dueño); `rules-check` acepta un `devbooster` de una entrada relativa del PATH (anterior al cambio). Antes de publicar rigorkit hay que publicar DevBooster 2.1.0 (subir versión): su CI lo instala De B4, menores sin cerrar: `verify` no ve el proyecto si `core.worktree` apunta fuera y el PATH ya tiene una carpeta suya; un `.git` roto cuenta como repositorio; con `.` en el PATH, `bin/rigorkit` ejecuta `dirname` del proyecto (anterior); una copia de otro paquete que alcance la limpiada con `./<nombre>` sobre otra base no se lista; con un `core.worktree` raro, un checkout parcial puede pasar por búsqueda completa. Desviación del plan: las versiones publicadas salen de los archivos de cada tag, no de toda su historia (INV-4). · Next step: commit de B4 con aprobación; después revisión de todo el cambio, verificación y aceptación.
Review stations: B1 sdd-reviewer 2 rondas y architecture-reviewer 1; B2 security-reviewer 1, architecture-reviewer 1, sdd-reviewer 2; B3 sdd-reviewer 2 y architecture-reviewer 1 (2 altos de la primera ronda corregidos y cerrados); B4 sdd-reviewer 2 y security-reviewer 2 (1 alto y 2 medios de la primera ronda; alto y medio de seguridad corregidos, el medio de QA es la decisión (b)); limpieza por paquete: security-reviewer 2 rondas (2 medios y 3 bajos corregidos y cerrados; 2 bajos nuevos anotados); sin altos ni medios abiertos · Approval decision: needs human.
References: [spec.md](spec.md), [plan.md](plan.md); rigorkit `26326ed`.
Dependencies checked: llamadas y tests afectados según `plan.md` (revisar si cambian).
Freeze: base `37cca3c`; test(red) `35bb980`, `120709d`, `433cb79`, `677c50f`, `111ab61`, `532baa6`, `4f95ae5` (los posteriores al primero solo añaden: comprobar sin `--red`). Evidencia 2026-12-30: 483 tests afectados, lint 0 errores, build y humo de `devbooster verify` y `supports verify-*`. B3 en rigorkit: base `26326ed`; test(red) `87a668c`, `62a42f1`; test(amend) `4f00d67` (AMEND-015-1, lista aprobada por el dueño 2026-12-30). Evidencia: suite completa 1191 tests, 0 fallos. B4: test(red) `85f3da0`, `c96525a`, `b3e9830`, `1b5245e`, `e4aa97c`, `e62e13a`, `b33ac18`; test(amend) `9d3fe89` (AMEND-015-2, aprobada por el dueño 2026-12-30, igual que la limpieza por paquete, pregunta 12). Evidencia: suite completa de rigorkit 1245 tests, 1241 pasan, 0 fallos, 2 omitidos, 2 todo; demostración en carpeta temporal con el historial real: borra 4 copias y detecta el test alterado; 104 escenarios cubiertos, traza PASS.

## Functional blocks
### B1 — `devbooster verify` da el mismo veredicto que hoy (RF-1..RF-10)
Tasks: T1, T2, T3 · Depends on: —.
Done when: los casos portados y los escenarios de RF-1..RF-10 en verde.
Read: spec RF-1..RF-10; plan «Contracts» y «Decisions»; scripts y tests de rigorkit.
Preserve: salida y códigos de los comprobadores; `code`, `git`, `supports` actuales.
Verify: `yarn test src/__tests__/015-verify`; tabla caso antiguo → nuevo.
Reviewers: sdd-reviewer, architecture-reviewer.
- [x] T1. Portar los casos de test y escribir los nuevos, en rojo. (RF-1..RF-10) [test · devbooster]
- [x] T2. Mover los cuatro scripts a `lib/commands/verify/` y buscar specs desde la carpeta más cercana que las tenga. (RF-1..RF-7, RF-10) [lib · devbooster]
- [x] T3. Comando `verify`, ayuda y README. (RF-8, RF-9) [cli · devbooster]

### B2 — La versión fijada manda también en `verify` (RF-11, RF-12)
Tasks: T4, T5 · Depends on: B1.
Done when: escenarios de RF-11 y RF-12 en verde y los de 014 sin cambios.
Read: spec RF-11, RF-12; plan «Algorithms»; `run-pinned-version.ts`; spec 014 RF-11..RF-15.
Preserve: comportamiento de `check`, `run`, `config`, `explain`, `test-rules`.
Verify: `yarn test src/__tests__/015-pinned`, `yarn test src/__tests__/014-pinned-version.test.ts`.
Reviewers: sdd-reviewer, architecture-reviewer, security-reviewer (ejecuta versiones según el proyecto).
- [x] T4. Tests en rojo con releases falsas. (RF-11, RF-12) [test · devbooster]
- [x] T5. `verify` fijable y `supports verify-*`. (RF-11, RF-12) [infrastructure · devbooster]

### B3 — rigorkit usa DevBooster y deja de publicar copias (RF-13..RF-15)
Tasks: T6, T7, T8, T9 · Depends on: B1, B2.
Done when: ningún archivo de `packs/` ni `tools/` contiene los comprobadores; suite de rigorkit en verde.
Read: spec RF-13..RF-15; plan «Risks».
Preserve: los demás scripts y skills; carpetas modificadas en `update`.
Verify: `node --test --test-concurrency=1` sobre los archivos tocados y suites 010; instalación en carpeta temporal.
Reviewers: sdd-reviewer, architecture-reviewer.
- [x] T6. Spec de rigorkit que remite a esta y tests en rojo. (RF-13..RF-15) [test · rigorkit]
- [x] T7. `rigorkit script verify`. (RF-13, RF-14) [core · rigorkit]
- [x] T8. Skills, plantillas, README, CI y borrado de scripts y atajos, con el `test(amend)` aprobado. (RF-13, RF-15) [sdd · rigorkit]
- [x] T9. Aviso de carpetas modificadas en la actualización. (RF-15) [lib · rigorkit]

### B4 — Limpieza segura de `specs/scripts/` (RF-16..RF-20)
Tasks: T10, T11 · Depends on: B3.
Done when: escenarios de RF-16..RF-20 en verde y la demostración de la spec hecha.
Read: spec RF-16..RF-20, INV-4; plan «Algorithms».
Preserve: nada fuera de los cuatro nombres en `specs/scripts/` se toca.
Verify: tests de la limpieza; regresión crítica; instalación real en carpeta temporal.
Reviewers: sdd-reviewer, security-reviewer (borra archivos).
- [x] T10. Tests en rojo, incluida la regresión crítica. (RF-16..RF-20) [test · rigorkit]
- [x] T11. Orden `clean-checkers` y su ayuda. (RF-16..RF-20) [lib · rigorkit]

## Verificación del cambio completo — 2026-12-30
Validation: pending
Evidencia: DevBooster `yarn test src` 1167 pasan, 5 omitidos, 4 todo; `verify tests` y `verify trace` (base `37cca3c`) PASS. rigorkit suite 1245, 1241 pasan, 0 fallos; traza PASS; 104 escenarios cubiertos; `rules-check`: sin reglas mecánicas en ambos repos. `verify tests` no corre en rigorkit (no declara rutas de test). Lint y build: la evidencia de B1/B2, no repetidos. CI de rigorkit sin ejecutar: fallará hasta publicar DevBooster 2.1.0.
Revisiones (sdd-reviewer, architecture-reviewer), sin altos:
- Medio, RF-13/RF-15: `sdd-tests` sigue hablando del comprobador del proyecto y `sdd-verify` no nombra `rigorkit script verify`.
- Medio, H2/RF-14: la instalación por defecto de rigorkit sigue en major 1, mínimo 1.1.0, sin `verify`.
- Medio: el formato de specs lo escribe rigorkit y lo lee DevBooster, sin test ni versión común.
- Medio/bajo: el README de DevBooster no cita `verify` entre los comandos que respetan la versión fijada ni el código 2.
- Medio: las reglas de bloqueo de `verify` están repartidas en casos `args[0] === "verify"` de `run-pinned-version.ts`.
- Bajos: `2.1.0` repetido en cinco sitios; `verify` busca DevBooster de forma distinta que los otros scripts; las constituciones no recogen los cambios.
- Bajos anteriores al cambio: carpetas ilegibles de specs o tests se saltan y puede aprobar; `log.showSignature` puede ejecutar `gpg.program` del proyecto (deducido, sin reproducir) o rechazar un `test(red)` firmado.

### Corrección tras la verificación (dueño: «Los cuatro», 2026-12-30)
Hechos: `sdd-tests` y `sdd-verify` nombran `rigorkit script verify`; README con `verify` y código 2; `log.showSignature=false` (RF-2.S2; reproducido: rechazaba un `test(red)` firmado). test(red) `0aed436`, `6dfd99e` (DevBooster), `2b6f163` (rigorkit). Segunda revisión: cerrados, sin altos ni medios. Evidencia: DevBooster 1168 tests más la línea añadida (92/92 del archivo); suite completa de rigorkit sin fallos.
Pendiente: instalación por defecto en 2.1.0. Cambiar `lib/devbooster.sh` a mínimo 2.1.0 y major 2 rompe 34 de 50 tests de 027 (publican 1.x): necesita `AMEND-015-3` aprobada. Además, quien tiene guardada la major 1 debe pasar a la del mínimo, y la comprobación de compatibilidad debe pedir `supports verify-*`.
Bajos sin cerrar: `verify scenarios` sin spec solo avisa si no hay ningún test (RF-7); las skills ya pasan `<spec.md>`.
Instalación por defecto (dueño: «Cambiar los tests»): hecha en rigorkit, sin commit. test(amend) `9ecee5e`, `2439d9d` (AMEND-015-3); test(red) `556289d`. Suite 1248: 1242 pasan, 2 fallan (`021` RF-4.H1/E2 fija el texto de ayuda de `install`/`update` con «1 at first, at least 1.1.0»; necesita enmienda). Revisión: medio abierto (con mínimo 2.1.0, `--devbooster-version` rechaza la versión fijada 1.x o 2.0.0 de un proyecto; decide el dueño); bajos: nota `newer-major` antigua puede sugerir una versión rechazada, y la ayuda de `update` no dice que la major sube sola.
Cierre (dueño: «No, solo 2.1.0», 2026-12-30): las versiones anteriores a 2.1.0 siguen rechazadas también con `--devbooster-version`; quien tenga un proyecto fijado a una debe subir su `version`. Consecuencia anotada: DevBooster y `script verify` pueden sugerir un `rigorkit update --devbooster-version` que rigorkit rechaza. Ayuda y `021` actualizados, test(amend) `a2e1924`. Suite completa de rigorkit sin fallos.

