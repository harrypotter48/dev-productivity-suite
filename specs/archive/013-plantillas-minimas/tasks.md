# Tasks — 013-plantillas-minimas
## Resume state
Stage: archived · Approvals: spec aprobada el 2026-12-25; plan y tareas dados por aprobados por el `/goal` del dueño el 2026-12-25; aceptación el 2026-12-29.
Authorized blocks: B1–B5 · Current block: ninguno.
Pending/blockers: ninguno.
Review stations: security-reviewer y sdd-reviewer, una ronda, hallazgos corregidos sin re-revisión · Approval decision: aceptada por el dueño el 2026-12-29.
References: `spec.md`, `plan.md`; base `main` en `e8b5319`; rama `feat/013-plantillas-minimas`, en `main` vía 014 (PR 17) y publicada en 2.0.0.
Config: `.rigorkit/project.yaml` (schema 1, lane software).
Freeze: no hubo commits `test(red)`.

## Functional blocks
### B1 — Crear es seguro y no acepta opciones sin efecto (RF-8, RF-10..RF-18, RF-20..RF-24, RF-27)
Tasks: T1–T6 · Depends on: ninguno.
Done when: con las plantillas actuales, los nombres, el destino, el deshacer, la interrupción, Git y los mensajes cumplen sus escenarios.
Read: plan Modelo de datos, Algorithms; `FileSystemProjectGenerator.ts`, `create-project.ts`, `commands/create/project.ts`, `InteractiveConfigService.ts`, `booster.schema.json`.
Preserve: INV-1, INV-2, INV-3.
Verify: escenarios de esos RF.
Reviewers: sdd-reviewer, architecture-reviewer, security-reviewer.
- [x] T1. Test de destino no vacío y enlace simbólico sobre el generador actual, en verde antes de tocarlo. (RF-15) [test]
- [ ] T2. Tests en rojo de opciones, nombre, comandos, deshacer, señales y Git. [test]
- [x] T3. `domain/project` (opciones, nombre, comandos) y esquema. (RF-8, RF-10..RF-14, RF-18, RF-23, RF-24) [domain]
- [x] T4. Generador con registro y deshacer, y `GitProjectInitializer`. (RF-15..RF-17, RF-20..RF-22) [infrastructure]
- [x] T5. CLI: preguntas, cancelación, señales, `validate` y avisos. (RF-8, RF-20, RF-24, RF-27) [cli]
- [ ] T6. Tests acotados y revisiones. [verify]

### B2 — Next funciona de punta a punta, con checks (RF-3..RF-5, RF-9, RF-19, RF-25, RF-26)
Tasks: T7–T11 · Depends on: B1.
Done when: las 7 variantes de `next` pasan instalación, tareas y `check` en la matriz del CI.
Read: plan Contracts y Decisions; `builtin.ts`, `plan-project-files.ts`, `addons/`, `templates/react-next/`.
Preserve: INV-4.
Verify: escenarios de esos RF para `next`.
Reviewers: sdd-reviewer, frontend-reviewer, security-reviewer.
- [ ] T7. Tests en rojo de composición, preset `next` y ejecución real (`DEVBOOSTER_E2E`). [test]
- [x] T8. Composición completa con addons `eslint`, `prettier`, `jest`, `checks`; quitar `github-actions`. (RF-4, RF-5, RF-9) [infrastructure]
- [x] T9. Plantilla `next` y preset `devbooster:next`. (RF-3, RF-19, RF-25, RF-26) [templates]
- [x] T10. `src/__tests__/013-runtime.test.ts` (sustituye a `scripts/verify-template.mjs`) y workflow de matriz. (RF-3, RF-25) [ci]
- [x] T11. Dueño: subir la rama y revisar la matriz; pegar fallos. [owner]

### B3 — React funciona de punta a punta (RF-3..RF-5, RF-9, RF-19, RF-25, RF-26)
Tasks: T12–T14 · Depends on: B2.
Done when: las 7 variantes de `react` pasan en la matriz.
Read: plan Contracts (columna `react`).
Preserve: INV-4.
Verify: escenarios de esos RF para `react`.
Reviewers: sdd-reviewer, frontend-reviewer.
- [x] T12. Tests en rojo de `react`. [test]
- [x] T13. Plantilla `react` (Vite y TypeScript), variantes de addons y preset. [templates]
- [x] T14. Dueño: matriz de `react`. [owner]

### B4 — Nest funciona de punta a punta (RF-3..RF-7, RF-9, RF-19, RF-25, RF-26)
Tasks: T15–T17 · Depends on: B2.
Done when: las 7 variantes de `nest` pasan en la matriz, con salud y variables inválidas comprobadas.
Read: plan Contracts (columna `nest`).
Preserve: INV-4.
Verify: RF-6, RF-7 y los de plantilla para `nest`.
Reviewers: sdd-reviewer, architecture-reviewer, security-reviewer.
- [x] T15. Tests en rojo de `nest`. [test]
- [x] T16. Plantilla `nest`, variantes de addons y preset. (RF-6, RF-7) [templates]
- [x] T17. Dueño: matriz de `nest`. [owner]

### B5 — Nombres nuevos, documentación y aceptación (RF-1, RF-2 y todos)
Tasks: T18–T22 · Depends on: B2, B3, B4.
Done when: solo existen `next`, `react` y `nest`; la matriz de 21 está en verde y aceptas.
Read: plan Risks.
Preserve: INV-4.
Verify: comprobador de escenarios `--strict`, traza de rama, suite completa y lint (dueño).
Reviewers: sdd-reviewer.
- [x] T18. Dueño: aprobar el `test(amend)` de `ConfigResolver.test.ts` y `run-check.scopes.test.ts`. [owner]
- [x] T19. Retirar plantillas y presets viejos y `basic-web`. (RF-1, RF-2, RF-19) [infrastructure]
- [x] T20. README y marca de versión mayor. [docs]
- [x] T21. Dueño: `yarn test`, `yarn lint`, `yarn build` y crear los tres proyectos. [owner]
- [x] T22. Evidencia en la spec, aceptación y archivo. [docs]

## Desviaciones y huecos
- T2, T7, T12, T15: no hay commits `test(red)` y el rojo solo se observó en `domain/project`. T2 y T7 quedan sin marcar; T12 y T15 figuran marcadas sin ese commit. No hay frontera congelada que verificar.
- T6: lint y build pasaron en el CI del PR 17; la comprobación de tests congelados no aplica. Queda sin marcar.
- T11, T14, T17: evidencia = matriz `Templates` 21 de 21 en el PR 17.
- T21: `test`, `lint` y `build` los corrió el CI; los tres proyectos los creó y probó el agente a petición del dueño.
- `scripts/verify-template.mjs` no se creó: la ejecución real vive en `013-runtime.test.ts`, activada con `DEVBOOSTER_E2E=1`.
- `ConfigResolver.test.ts` y `run-check.scopes.test.ts`: enmienda aprobada por el dueño el 2026-12-25 (spec.md, Completion criteria). En el segundo, la etiqueta `RF-11.H1` nombra ahora un caso de fallo; el caso correcto está en `013-templates.test.ts`.
- `check-branch-trace.mjs --base e8b5319`: `src` sin avisos; quedan 22 en `templates`, excepción aprobada por el dueño el 2026-12-25 (citar ahí llevaría los IDs a los proyectos generados). El comprobador no lee lo que sigue a una expresión regular con comillas, así que no prueba que no falte ninguna cita.
