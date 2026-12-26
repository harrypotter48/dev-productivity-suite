# Tasks — 014-convenciones-frontend
## Resume state
Stage: review · Approvals: spec aprobada 2026-12-25 (ver `spec.md`, Approval y Clarification 2).
Authorized blocks: B1, B2, B3 · Current block: B3 · Current task: revisiones.
Pending/blockers: el caso de subpath de `014-review.test.ts` sin commitear (espera al dueño); aceptación del dueño · Next step: esa decisión.
Review stations: seguridad, ronda 2: sin altos ni medios de la 014. QA, verificación extra aprobada por el dueño: M2 cerrado; M3 (subpath por alias), corregido después y sin verificar por QA · Approval decision: needs human.
References: `spec.md`, `plan.md`.
Dependencies checked: pendiente.
Freeze: base `b577d3d`; red `cbca001`; tests en `src/__tests__/014-*.test.ts`. Enmiendas: dos casos de la 013 (ruta nueva) y su helper (versión real), esta última aprobada por el dueño el 2026-12-25.
Evidence (2026-12-25): `yarn test src` 1036 pasan, 5 omitidos, con `014-review.test.ts` presente · `yarn build` sin errores · `yarn lint` 0 errores, 20 avisos · `check-scenarios --strict` 64 escenarios · `check-branch-trace --base b577d3d` PASS · `check-frozen-tests` PASS con las regresiones commiteadas; falla mientras el caso de M3 siga sin commitear · `rules-check`: el proyecto no tiene reglas mecánicas · e2e `next` y `react` (variante all, CLI compilada): instalan, pasan tareas y `check` · delegación real 2.0.0 → 1.4.0 instalada: añade 71 ms; sin delegar, 1 ms.

## Functional blocks
### B1 — Un proyecto Next o React nace y se mantiene con la disposición acordada (RF-1..RF-9)
Tasks: T1, T2, T3 · Depends on: —.
Done when: `next` y `react` generados dan cero hallazgos y cada violación de la spec bloquea.
Read: spec RF-1..RF-9; `builtin.ts`; `templates/{next,react}`; `addons/jest`.
Preserve: INV-3, INV-4, INV-5; 006 (cada regla con un caso que falla y uno que pasa).
Verify: `yarn test src/__tests__/014-conventions.test.ts`, `yarn test src`.
Reviewers: sdd-reviewer.
- [x] T1. Tests de RF-1..RF-9 en rojo. (RF-1..RF-9) [test]
- [x] T2. Reglas de los presets `next` y `react`. (RF-3..RF-9) [infrastructure]
- [x] T3. Mover las plantillas y sus tests bajo `src/presentation/`; `test(amend)` de los casos de la 013. (RF-1, RF-2) [templates]

### B2 — Un proyecto nuevo fija su versión (RF-10, RF-16)
Tasks: T4, T5 · Depends on: —.
Done when: la configuración generada lleva la versión exacta, salvo dentro de un repositorio, donde se avisa.
Read: spec RF-10, RF-16; `create-project.ts`, `plan-project-files.ts`.
Preserve: 013 RF-21.E1 (sin checks, sin avisos) y el orden de Git.
Verify: `yarn test src/__tests__/014-pinned-version.test.ts`, `yarn test src/application`.
Reviewers: sdd-reviewer.
- [x] T4. Tests de RF-10 y RF-16 en rojo. [test]
- [x] T5. Fijar la versión y avisar. [application · infrastructure]

### B3 — Cada proyecto se revisa con la versión que fija (RF-11..RF-15)
Tasks: T6, T7 · Depends on: B2.
Done when: los cinco comandos ejecutan la versión pedida y nada que no esté instalado.
Read: spec RF-11..RF-15, INV-1, INV-2; `main.ts`, `version.ts`, `ConfigResolver.ts`.
Preserve: el comportamiento de hoy sin `version` o sin configuración; códigos de salida 2 de uso.
Verify: `yarn test src/__tests__/014-pinned-version.test.ts`, prueba manual con la CLI compilada.
Reviewers: sdd-reviewer, security-reviewer.
- [x] T6. Tests de RF-11..RF-15 en rojo. [test]
- [x] T7. Elegir y ejecutar la versión. [domain · infrastructure · main]

## Deviations
- `test(amend)` fuera de lo autorizado al empezar: el helper de `013-templates.test.ts`; aprobado por el dueño.
- Los mensajes de los dos `test(amend)` se reescribieron para citar la spec; sin cambios de contenido.
- `jest.setup.js` nuevo: el aviso de VM Modules de Node caía en un test que lee `stderr` (fallaba igual antes del cambio al correr solo `commands/run`).
- Lint: se corrigieron dos errores de formato que dejó la traza de la 013.
- Solo se probó la variante `all` de los proyectos generados; la matriz completa corre en CI al subir.

## Reviews
- Corregido (seguridad): release dentro del proyecto con `HOME` en él; `run` ignoraba un pin ilegible; `.tsx` con sufijo se bloqueaba.
- Corregido (QA): `check` fallaba en un paquete sin `tsconfig.json` en la raíz; `__tests__`/`__mocks__` en sufijos; carpeta `..x` contada como fuera. Después de la ronda 2: paquete que extiende la raíz (M2), regla de paquete escrita por nombre y sus subpaths (M3).
- Abiertos, bajos: frontera del proyecto cuando Git falla y `HOME` es el repo; YAML que `run` lee y el lector del pin no; el mensaje de instalación puede proponer una versión anterior (reapunta el lanzador global); dos releases con la misma versión; Git caído al crear un proyecto anidado; `page-imports` acepta cualquier archivo bajo `pages/`; la llamada en `main.ts` no tiene test automático.
- Fuera de la 014, alto y anterior (009): una regla `cdk-template` con `synth` propio ejecuta por shell un comando que declara el proyecto.

