# Capability — verify (comprobadores de SDD)

Estado actual de `devbooster verify` tras el cambio 015 (archivo: `specs/archive/015-comprobadores-en-devbooster/`). Es la única implementación de las comprobaciones de tests congelados, traza de ramas y escenarios; rigorkit la pide y no guarda copia.

## Invariants
- INV-1: Una comprobación que no pudo correr nunca cuenta como aprobada.
- INV-2: Las tres comprobaciones solo leen: no escriben en el proyecto ni ejecutan código suyo, tampoco por la configuración de Git (fsmonitor, hooks, firmas).

## Current contracts
- `verify tests --base <sha>` falla si un commit posterior al límite cambia un test declarado en la constitución, salvo `test(amend)` con una cita existente en ese commit (un `RF-n` suelto no cuenta), o un `test(red)` posterior que solo añade líneas cuando no se indicó el commit aprobado. Los cambios de tests sin confirmar también fallan. (015 RF-1..RF-4)
- `verify trace` (base o archivo de diff) falla si una rama nueva de JavaScript o TypeScript no tiene en su bloque del diff un escenario `RF-n.<tipo>k` o un `INV-n`. (015 RF-5)
- `verify scenarios` exige los cuatro tipos por RF (con escenarios o con `n/a` y motivo) y un test con el ID del escenario y el del cambio; sin nombrar spec, un cambio sin ningún test solo avisa. Sin rutas, busca desde la carpeta más cercana con `specs/changes` hasta la raíz del repositorio. (015 RF-6, RF-7, RF-10)
- Argumentos inválidos o entradas ilegibles fallan con el motivo. Salida: 0 aprueba, 1 no; 2 cuando la versión fijada o su configuración impiden comprobar. (015 RF-8, RF-9)
- La versión fijada del proyecto comprobado manda, como en `check`; `supports verify-tests|verify-trace|verify-scenarios` responde según la versión que correría. (015 RF-11, RF-12)

## Límites conocidos
- Los filtros `clean` de Git siguen corriendo al comparar, y Git refresca su caché de índice.
- `verify scenarios` con rutas de otro proyecto usa la versión de la carpeta actual.
- Las carpetas de specs o tests ilegibles se saltan y la comprobación puede aprobar.
- Con `core.worktree` apuntando fuera y una carpeta del proyecto ya en el PATH, `verify` puede no ver el proyecto; un `.git` roto cuenta como repositorio.
- El formato de spec lo escribe rigorkit y lo lee DevBooster, sin test ni versión común.
- Sin indicar el commit aprobado, añadir líneas a un test puede anularlo; una cita prueba que lo citado existe, no que el dueño aprobó la enmienda.

## Verification references
`src/__tests__/015-*.test.ts`; spec, plan, casos portados y revisiones en `specs/archive/015-comprobadores-en-devbooster/`.
