# Spec 008 — Deuda técnica de DevBooster y de `check`
> Status: approved · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-8 — bloque B de la deuda diferida: ESLint roto, acciones de commander inalcanzables (HW-01), las tres decisiones menores de 006, la etiqueta de capa de `config` y los borrados en `check --base`.
Artifacts: spec+plan+tasks

## Context and goal
Desde HU-1 el `yarn lint` del repo falla por configuración (~180 errores), por eso el CI no lo corre. `main` registra en commander las acciones de `code context` y `git compact` que nunca se alcanzan (HW-01). La revisión de 006 dejó decisiones pendientes que el dueño ya aprobó (aclarar la resolución de `extends`, mantener el formato nuevo de errores, avisar de las reglas `off` con casos en `test-rules`), la etiqueta de capa de una rebaja heredada en `config` y un hueco de 005: borrar un archivo no vuelve "introducido" un hallazgo de carpeta o de archivo, y `--base` no bloquea esa regresión. Esta historia cierra esas cinco deudas en cuatro bloques y deja el lint en el CI. Los commits `fix:` de los bloques B3 y B4 serán los primeros que lleguen a `main` después de 1.1.0 y dispararán el primer PR de release (1.1.1).

## Users / actors
- El dueño, que quiere `yarn lint` en verde y que el CI lo exija.
- Quien mantiene el CLI, que quiere código sin acciones muertas.
- Quien usa `check --base` en un PR y espera que borrar `index.ts` de una carpeta bloquee.
- Quien escribe reglas con `tests` y las apaga con `off` sin darse cuenta de que sus casos dejan de correr.

## User stories
- H1: Como dueño quiero que `yarn lint` pase sin errores y que cada PR lo ejecute.
- H2: Como mantenedor quiero que no queden `action` de commander inalcanzables para `code context` y `git compact`.
- H3: Como autor de reglas quiero que `test-rules` me avise de las reglas `off` que tienen casos.
- H4: Como usuario de `config` quiero que la rebaja heredada diga la capa que la declaró.
- H5: Como usuario de `check --base` quiero que borrar un archivo cuente como tocar su carpeta.

## Acceptance
`yarn lint` termina sin errores y el CI lo corre antes del build; `devbooster code context` y `devbooster git compact` se comportan igual y siguen saliendo en `--help`, sin `action` muerta; la spec de la capability `check` dice que `extends` se resuelve desde el directorio del config; `test-rules` avisa de las reglas `off` con casos sin cambiar su código de salida; `config` etiqueta la rebaja heredada con la capa que la declaró; `check --base` considera introducido un hallazgo de archivo o de carpeta causado por un borrado.

## Invariants
- INV-1: Sin borrados en el cambio, `check` produce la misma salida y el mismo código de salida que antes de este cambio.
- INV-2: Los únicos códigos de salida de `check` siguen siendo 0, 1 y 2; `test-rules` mantiene 0 y 1.
- INV-3: El commit del `lint:fix` solo reformatea (prettier, orden de imports): no cambia comportamiento y la suite pasa igual antes y después.
- INV-4: Ningún test congelado cambia sin un `test(amend)` aprobado por el dueño.
- INV-5: Un archivo borrado nunca tiene hallazgos propios; solo afecta a los hallazgos de su carpeta y a los de archivo que dependen de él.
- INV-6: Los workflows siguen con permisos mínimos y acciones fijadas por SHA (INV-2 de la 007).

## Functional requirements (EARS)
### ESLint y CI (B1)
- RF-1: THE SYSTEM SHALL tener un `.eslintrc.json` sin reglas inexistentes, de modo que `yarn lint` no falle por configuración.
- RF-2: THE SYSTEM SHALL aceptar en `yarn lint` los imports de `src/` con sufijo `.js` (ESM), sin errores de `import/extensions` ni de resolución.
- RF-3: WHEN el dueño corre `yarn lint:fix`, THE SYSTEM SHALL quedar con `yarn lint` sin errores; el reformateo de archivos previos va en un commit aparte que solo cambia formato.
- RF-4: WHEN se abre o actualiza un pull request, o se hace push a `main`, THE SYSTEM SHALL ejecutar `yarn lint` en el CI después de `yarn install --immutable` y antes de `yarn build`, y un error de lint SHALL fallar el CI.
### Acciones de commander (B2)
- RF-5: THE SYSTEM SHALL declarar `code context` y `git compact` en commander solo para `--help`, sin `action` asociada.
- RF-6: WHEN se ejecuta `devbooster code context …` o `devbooster git compact …`, THE SYSTEM SHALL comportarse como hoy (los atiende `main`, mismos códigos de salida) y `devbooster --help` SHALL seguir listándolos.
### Decisiones de 006 (B3)
- RF-7: THE SYSTEM SHALL decir, en la spec de la capability `check`, que la referencia `extends` de un config se resuelve desde el directorio del config y la de un preset desde el directorio del preset, y que los errores de validación tienen la forma `archivo: regla id (capa).campo`.
- RF-8: WHEN `test-rules` encuentra una regla con `off` que tiene `tests`, THE SYSTEM SHALL imprimir un aviso con el id de la regla y el número de casos, indicando que no se ejecutaron, sin cambiar el código de salida.
- RF-9: WHEN `config` muestra una regla heredada rebajada, THE SYSTEM SHALL etiquetarla con la capa que declaró la rebaja (`severity` y `reason`), no con la capa que la pisó después.
### Borrados en `--base` (B4)
- RF-10: THE SYSTEM SHALL incluir en el resultado del puerto de cambios las rutas borradas desde el ancestro común (un renombrado cuenta como borrado de la ruta vieja y cambio de la nueva), marcadas como borradas y sin líneas añadidas.
- RF-11: WHEN un archivo borrado estaba bajo una carpeta con un hallazgo de carpeta o de archivo, THE SYSTEM SHALL considerar introducido ese hallazgo y el hallazgo SHALL bloquear si su severidad es `blocker`.
- RF-12: WHILE un archivo está borrado, THE SYSTEM SHALL no generar hallazgos propios para él ni marcarlo `introduced` por línea.
- RF-13: WHEN se usa `--changed`, THE SYSTEM SHALL contar como cambiada una carpeta cuando se borró algún archivo bajo ella, igual que cuando se modificó.

## Non-functional requirements
- NFR-1: `yarn lint` termina en menos de 60 segundos en el repo [proposed; medido por el dueño].
- NFR-2: Calcular los borrados no añade más de una llamada a Git por ejecución de `check --base` [proposed].

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | `.eslintrc.json` | se carga con ESLint | no menciona ninguna regla inexistente |
| RF-1.E1 | edge | el archivo | se lee | conserva `prettier/prettier`, `no-var` y `prefer-const` como `error` |
| RF-1.F1 | failure | la config | se busca `@typescript-eslint/prefer-const` | no aparece |
| RF-1.S | n/a — configuración de herramienta sin entrada externa | | | |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | un `src/` con imports `./x.js` | se corre ESLint | no hay errores de `import/extensions` |
| RF-2.E1 | edge | un import con sufijo `.ts` de un archivo `.ts` | se corre ESLint | se reporta como error de `import/extensions` (en ESM se escribe `.js`; el import sin sufijo lo detecta `tsc` o el runtime, no ESLint) |
| RF-2.F1 | failure | un import a un archivo inexistente | se corre ESLint | se reporta como `import/no-unresolved` |
| RF-2.S | n/a — configuración de herramienta | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | el commit de formato | se compara con el anterior | solo hay cambios de espacios, comillas, comas y orden de imports |
| RF-3.E1 | edge | la suite completa | corre antes y después | mismo número de tests y todos pasan |
| RF-3.F1 | failure | `yarn lint` tras el formato | termina con errores | no se cierra el bloque |
| RF-3.S | n/a — formato sin entrada externa | | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | el workflow de CI | se analiza | tiene el paso `yarn lint` |
| RF-4.E1 | edge | los pasos | se leen | el orden es instalar, `yarn lint`, `yarn build`, `yarn test` |
| RF-4.F1 | failure | el paso de lint | se lee | no tiene `continue-on-error` |
| RF-4.S1 | security | el workflow | se analiza | los permisos siguen `contents: read` y las acciones siguen fijadas por SHA |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | el CLI construido | se lee `devbooster --help` | lista `code` y `git` |
| RF-5.E1 | edge | `code --help` y `git --help` | se leen | listan `context` y `compact` |
| RF-5.F1 | failure | el código de `DevBoosterCLI` | se busca `runContext([])` y `runCompact([])` | no hay ninguna `action` que los llame |
| RF-5.S | n/a — sin entrada externa | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | `devbooster code context` con argumentos válidos | se ejecuta | lo atiende `main` con la salida y el código de hoy |
| RF-6.E1 | edge | `devbooster git compact --help` | se ejecuta | imprime la ayuda del helper |
| RF-6.F1 | failure | `devbooster code context` sin argumentos | se ejecuta | termina con el mismo código de uso (2) que antes |
| RF-6.S | n/a — sin datos nuevos | | | |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | la spec de la capability `check` | se lee la resolución de `extends` | dice "desde el directorio del config" y "desde el directorio del preset" |
| RF-7.E1 | edge | la misma spec | se lee la validación | documenta la forma `archivo: regla id (capa).campo` |
| RF-7.F1 | failure | la misma spec | se busca "desde el archivo que la declara" | ya no aparece |
| RF-7.S | n/a — documentación | | | |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | una regla `off` con 2 casos | se ejecuta `test-rules` | imprime un aviso con su id y "2" casos no ejecutados |
| RF-8.E1 | edge | una regla `off` sin casos | se ejecuta | no hay aviso |
| RF-8.F1 | failure | las demás reglas pasan y una `off` tiene casos | se ejecuta | el código de salida es 0 y el aviso no cuenta como fallo |
| RF-8.S1 | security | la regla `off` tiene un nombre o razón con caracteres de control | se imprime el aviso | se neutralizan igual que el resto de la salida |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | la raíz rebaja una regla con `reason` y un paquete hereda sin tocar | se ejecuta `config` en el paquete | la etiqueta de capa es la raíz |
| RF-9.E1 | edge | un paquete rebaja él mismo la regla | se ejecuta `config` en el paquete | la etiqueta es la del paquete |
| RF-9.F1 | failure | un paquete pisa la regla y la deja en `blocker` | se ejecuta `config` | no hay rebaja heredada ni etiqueta de rebaja |
| RF-9.S | n/a — sin entrada externa nueva | | | |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | un archivo borrado desde la base | se pide el cambio | está en el mapa marcado como borrado, sin líneas añadidas |
| RF-10.E1 | edge | un archivo renombrado | se pide el cambio | la ruta vieja está como borrada y la nueva como cambiada |
| RF-10.F1 | failure | no hay borrados | se pide el cambio | el resultado es el de antes |
| RF-10.S1 | security | una ruta borrada con caracteres raros o un salto de línea | se lee el cambio | se trata como dato (separador NUL) y no ejecuta nada |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | `git rm src/features/a/index.ts` y una regla que exige `index.ts` en `features/*` | `check --base main` | el hallazgo "falta index.ts" es introducido y el exit es 1 |
| RF-11.E1 | edge | se borra un archivo de una carpeta sin hallazgos | `check --base main` | no hay hallazgos nuevos ni cambia el exit |
| RF-11.F1 | failure | el hallazgo de carpeta existía antes y se borra otro archivo sin relación | `check --base main` | sigue siendo introducido porque la carpeta fue tocada (comportamiento acordado) |
| RF-11.S | n/a — cubierto por RF-10.S1 | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | un archivo borrado | `check --base` | ningún hallazgo lo nombra como archivo con línea propia |
| RF-12.E1 | edge | un hallazgo con línea propia en un archivo que quedó | `check --base` | sigue decidiéndose por líneas añadidas |
| RF-12.F1 | failure | una regla de archivo que apunta a la ruta borrada | `check --base` | no genera hallazgo para el borrado |
| RF-12.S | n/a — cubierto por INV-5 | | | |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | un archivo borrado en el árbol de trabajo | `check --changed` | la carpeta cuenta como cambiada y su hallazgo de carpeta se reporta |
| RF-13.E1 | edge | un archivo borrado y preparado (`git rm`) | `check --changed` | igual que el caso sin preparar |
| RF-13.F1 | failure | sin borrados | `check --changed` | salida igual a la de hoy |
| RF-13.S | n/a — sin entrada externa nueva | | | |

## Out of scope
- `devbooster check --rule <id>` (bloque C, spec nueva).
- HW-02 (comandos ocultos `init` y `list`).
- La intercepción posicional frágil de `main` (`--version` delante de `code context`): al quitar solo las `action` sigue igual.
- Cancelar un prompt con Ctrl-C, mensaje final fijo, exit codes sin documentar y demás desajustes del baseline del CLI.
- Publicar la versión: la hace release-please con el primer `fix:`.

## Completion criteria
- Todos los escenarios probados/verdes; el verificador no deja ninguno sin cubrir.
- `yarn lint`, `yarn build` y `yarn test` pasan (los corre el dueño; el agente corre solo tests acotados).
- Los tests congelados cambiados (005 RF-14.F1, `layers.test`) lo están por `test(amend)` aprobado.
- La spec de la capability `check` y el baseline del CLI quedan actualizados, y el roadmap marca HU-8.
- El CI del PR corre lint, build y tests en verde.

## Questions and answers
1. ¿Cómo se arregla el ESLint? → Arreglar la config y correr `lint:fix`; el reformateo de los archivos previos va en un commit aparte, y el dueño corre `yarn lint:fix` (dueño, 2026-12-02).
2. ¿El lint entra al CI? → Sí, como paso que falla el CI (dueño, 2026-12-02).
3. ¿Qué se hace con HW-01? → Quitar las `action` inalcanzables; `main` sigue interceptando (dueño, 2026-12-02).
4. ¿Qué extras entran? → La etiqueta de capa de `config` y los borrados en `check --base`; HW-02 queda fuera (dueño, 2026-12-02).
5. ¿Qué cuenta como "introducido" con un archivo borrado? → El borrado cuenta como tocado: el puerto devuelve las rutas borradas y un hallazgo de carpeta o de archivo causado por un borrado es introducido; los borrados no tienen hallazgos propios (dueño, 2026-12-02). Esto contradice el test congelado RF-14.F1 de la 005 y pasa por un `test(amend)` aprobado.
6. ¿Una historia o dos? → Una historia con cuatro bloques y una aceptación al final (dueño, 2026-12-02).
7. Decisiones de 006 ya aprobadas (dueño, 2026-12-02): `extends` se resuelve desde el directorio del config (se aclara el texto, no el código), se mantiene el formato `archivo: regla id (capa).campo` y `test-rules` avisa de las reglas `off` con casos.
8. Interpretaciones del agente a confirmar con la aprobación de la spec: (a) el aviso de `test-rules` va por la salida estándar: en texto como una línea antes del resumen y en `--format json` como un campo `notices` que solo existe cuando hay avisos (corregido al leer el código: `test-rules` sí tiene `--format json`); (b) "la capa que declaró la rebaja" es la capa de la que viene el par `severity`+`reason` efectivo, aunque otra capa haya pisado otros campos de la regla; (c) el lint no se aplica a los tests (`**/*.test.ts` siguen ignorados, como hoy); (d) borrar un archivo toca su carpeta y todas las ancestras con hallazgo de carpeta, igual que modificarlo (regla de carpeta de 005 RF-13); (e) los tests de esta historia viven junto a su código (`*.test.ts`, `describe("008-check-debt")`) y los del CI y del lint en `src/__tests__/check-debt-*.test.ts`, por el camino de tests congelados de la constitución.

## Open questions
- Ninguna.

## Delivery evidence
- Base `93a78c6` (cierre de 007); test(red) `75aeace` (49 tests: 20 en rojo, 25 guardas, 4 `it.todo` de RF-3); frontera en freeze.md. Una enmienda aprobada, AMEND-008-A (`29c06cc`): el test RF-14.F1 de la 005 en `GitRepositoryChanges.test.ts` ahora espera el borrado marcado. `check-frozen-tests --base 93a78c6 --red 75aeace`: PASS (1 enmienda citada).
- Implementación: B2 `830f90d` (sin `action` muertas; HW-01 resuelto en el baseline), B3 `8383da7` (aviso de `test-rules`, `severityLayer`) y `11319b6` (texto de la capability), B4 `9dd055b` (`FileChange.deleted`, `introduced.ts`), B1 `4e5e2e2` (config de ESLint y paso de lint en el CI) con la dependencia `cc43eb6` y el formato `3cfedd1` (solo orden de imports y corte de líneas, revisado ignorando espacios). Comentarios de trazabilidad `docs(008)` y la corrección de la revisión `89a4ef0`.
- Verificación: `check-branch-trace --base 93a78c6` PASS; `check-scenarios --strict` 52 escenarios. El dueño corrió `yarn add -D eslint-import-resolver-typescript@^3`, `yarn lint`, `yarn lint:fix`, y `yarn build` y `yarn test` completos: todo en verde con 4 `it.todo` (2026-12-03).
- Demo manual (2026-12-03, repo Git temporal, `dist` reconstruido): `git rm src/features/a/index.ts` y `check --base main` → hallazgo "falta index.ts" introducido, exit 1; sin borrado → 0 hallazgos y exit 0; `check --changed` reporta la carpeta. `test-rules` con una regla `off` con un caso imprime el aviso y sale 0; en JSON añade `notices`. `--help` lista `code` y `git`; `git compact --help` y `code context` sin argumentos (exit 2) como antes.
- Revisión independiente (2026-12-03, solo lectura sobre 93a78c6..HEAD): sin hallazgos altos ni medios. Corregido (bajo): un paquete que solo reemplaza el `reason` de una rebaja heredada ahora es la capa de la rebaja; sin test propio porque exigiría un `test(amend)` (AMEND-008-B, no pedido). Aceptado sin cambio (bajo): `devbooster --opción code context`, si llegara a commander sin pasar por `main`, sale 0 en silencio en vez de 2; el CLI no tiene opciones globales y esa ruta hoy es "opción desconocida".
- Pendiente: el primer CI en el PR con `yarn lint` y el primer PR de release (los commits `fix:` de B3 y B4 lo disparan, 1.1.1).
