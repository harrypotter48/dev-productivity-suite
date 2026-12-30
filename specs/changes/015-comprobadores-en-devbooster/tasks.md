# Tasks — 015-comprobadores-en-devbooster

## Resume state
Stage: Build · Approvals: spec, plan y tareas aprobados 2026-12-30; cambios de la spec (preguntas 10 y 11) decididos 2026-12-30.
Authorized blocks: B1, B2 · Current block: B2 cerrado con commit · Current task: T5 hecha; aceptación al cerrar el cambio.
Pending/blockers: sin cerrar, a sabiendas: filtros `clean` de Git siguen corriendo en el diff, Git refresca su caché de índice al comparar, `verify scenarios` con rutas de otro proyecto usa la versión de la carpeta actual, ningún test ejecuta `main.ts`; de B1, tres huecos heredados. Antes de publicar hay que subir la versión: la 2.0.0 publicada no tiene `verify` · Next step: tests de B3 (rigorkit), con la lista de tests de rigorkit que necesitan `test(amend)` aprobada por el dueño.
Review stations: B1 sdd-reviewer 2 rondas y architecture-reviewer 1; B2 security-reviewer 1, architecture-reviewer 1, sdd-reviewer 2, sin altos; los tres puntos de la segunda ronda se corrigieron por decisión del dueño sin nueva revisión · Approval decision: needs human.
References: [spec.md](spec.md), [plan.md](plan.md); rigorkit `26326ed`.
Dependencies checked: llamadas y tests afectados según `plan.md` (revisar si cambian).
Freeze: base `37cca3c`; test(red) `35bb980`, `120709d`, `433cb79`, `677c50f`, `111ab61`, `532baa6`, `4f95ae5` (los posteriores al primero solo añaden: comprobar sin `--red`). Evidencia 2026-12-30: 483 tests afectados, lint 0 errores, build y humo de `devbooster verify` y `supports verify-*`.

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
- [ ] T6. Spec de rigorkit que remite a esta y tests en rojo. (RF-13..RF-15) [test · rigorkit]
- [ ] T7. `rigorkit script verify`. (RF-13, RF-14) [core · rigorkit]
- [ ] T8. Skills, plantillas, README, CI y borrado de scripts y atajos, con el `test(amend)` aprobado. (RF-13, RF-15) [sdd · rigorkit]
- [ ] T9. Aviso de carpetas modificadas en la actualización. (RF-15) [lib · rigorkit]

### B4 — Limpieza segura de `specs/scripts/` (RF-16..RF-20)
Tasks: T10, T11 · Depends on: B3.
Done when: escenarios de RF-16..RF-20 en verde y la demostración de la spec hecha.
Read: spec RF-16..RF-20, INV-4; plan «Algorithms».
Preserve: nada fuera de los cuatro nombres en `specs/scripts/` se toca.
Verify: tests de la limpieza; regresión crítica; instalación real en carpeta temporal.
Reviewers: sdd-reviewer, security-reviewer (borra archivos).
- [ ] T10. Tests en rojo, incluida la regresión crítica. (RF-16..RF-20) [test · rigorkit]
- [ ] T11. Orden `clean-checkers` y su ayuda. (RF-16..RF-20) [lib · rigorkit]
