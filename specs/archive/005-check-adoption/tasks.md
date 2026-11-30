# Tasks — 005-check-adoption
## Resume state
Stage: Verify (código en verde salvo dos tests defectuosos, revisión independiente en curso) · Approvals: spec aprobada 2026-11-30; plan (D1..D9) y bloques B1..B5 aprobados 2026-11-30.
Authorized blocks: B1..B5 · Current block: — · Current task: —.
Pending/blockers: (1) Dos tests del `test(red)` son defectuosos por error mío y necesitan una enmienda aprobada: `adoption.test.ts` (RF-3.E1 pasa una tupla `readonly` a una función con parámetros mutables y la suite entera no compila) y `run-check.adoption.test.ts` RF-15.F1 (las dos reglas evalúan ambos archivos, así que el `blocker` también es introducido). Con las dos correcciones en copias temporales la lógica pasa (16 y 13 tests). (2) `yarn lint` del repo sigue con la config rota previa (diferido). (3) Aceptación del slice por el dueño · Next step: enmienda AMEND-005-A, revisión independiente, aceptación.
Review stations: pendiente (sdd-reviewer, architecture-reviewer, security) · Approval decision: needs human.
References: `spec.md` (clarificación ronda 1), `plan.md`, `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md`.
Dependencies checked: único consumidor de los puertos de check es `src/main.ts`; el contrato JSON solo gana campos opcionales; qagate (BP-41) y rigorkit (BP-35) consumen la salida.
Freeze: base e027372760ce48198c2e8335845cb8a17f23722d · test(red) 5b9601207bd2c17416d31f12b762a28939ebe705; rutas `src/**/__tests__/**/*.ts`, `src/**/*.test.ts`, `src/**/*.spec.ts`.

## Functional blocks
### B1 — Config de rebaja y de ignore (RF-1, RF-2, RF-8, RF-17.F1)
Tasks: T1, T2 · Depends on: —.
Done when: una rebaja sin motivo, un motivo sin rebaja, un `until` inválido y un `ignore` mal formado dan exit 2 con ruta, y los válidos cargan.
Read: RF-1, RF-2, RF-8 y escenarios; plan (Data model, D8).
Preserve: errores y tipos de HU-1 a HU-5; sin respaldo silencioso.
Verify: RF-1.*, RF-2.*, RF-8.*, RF-17.F1; regresión de los tests del loader anteriores.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T1. Tipos (`reason`, `until`, `ignore`) y fragmento común del esquema en los quince tipos. (RF-1, RF-2, RF-8) [domain/infrastructure · dev-productivity-suite]
- [x] T2. Validación semántica (rebaja sin motivo, motivo sin rebaja, `until`, `ignore`) y normalización. (RF-1, RF-2, RF-8) [infrastructure · dev-productivity-suite]

### B2 — Cambios de Git y marca de hallazgo de archivo (RF-10, RF-12..RF-14, RF-16)
Tasks: T3, T4, T5 · Depends on: —.
Done when: el adaptador entrega los archivos cambiados con sus líneas añadidas, un `--base` inválido falla con la causa y los hallazgos de archivo están marcados.
Read: RF-10, RF-13, RF-14, RF-16 y escenarios; plan (Algorithms, D2..D4, D7).
Preserve: INV-1 y INV-3; los hallazgos y su salida no cambian.
Verify: RF-13.*, RF-14.*, RF-16.* y que los tests de las reglas siguen en verde.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T3. Puerto `RepositoryChanges` y `GitRepositoryChanges` con validación de `ref`. (RF-14, RF-16) [domain/infrastructure · dev-productivity-suite]
- [x] T4. Marca interna de hallazgo de archivo y su uso en las reglas que construyen hallazgos sin línea propia y en los `parse-error`. (RF-13) [domain · dev-productivity-suite]
- [x] T5. Función pura `introduced` (marcado y filtrado por archivos cambiados). (RF-10, RF-13, RF-14) [application · dev-productivity-suite]

### B3 — Adopción: ignore y avisos (RF-3..RF-7)
Tasks: T6 · Depends on: B1.
Done when: las rebajas, los `ignore` y los avisos salen en cada ejecución con el orden y los conteos de la spec.
Read: RF-3..RF-7 y escenarios; plan (Algorithms, D1, D6).
Preserve: severidades y conteos de HU-1 a HU-5 cuando no hay rebajas.
Verify: RF-3.*, RF-4.*, RF-5.*, RF-6.*, RF-7.*.
Reviewers: sdd-reviewer + architecture-reviewer.
- [x] T6. `applyAdoption`: oculta por `ignore` y genera los avisos (`downgrade`, `expired`, `ready-to-raise`, `ignore`, `ignore-unused`). (RF-3..RF-7) [application · dev-productivity-suite]

### B4 — Orquestación y salida (RF-9, RF-10, RF-11, RF-12, RF-15, RF-17)
Tasks: T7, T8 · Depends on: B1, B2, B3.
Done when: `check` acepta `--changed` y `--base`, imprime avisos y marcas y solo bloquea lo introducido, y la salida sin las opciones es idéntica a la de HU-5.
Read: RF-9..RF-12, RF-15, RF-17 y escenarios; plan (Contracts, D5, D9).
Preserve: contrato JSON y exits 0/1/2; los tests de HU-1 a HU-5 sin cambios.
Verify: RF-9.*, RF-10.*, RF-11.*, RF-12.*, RF-15.*, RF-17.*; regresión completa.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T7. `runCheck` con adopción, marcado, filtrado, resumen separado y exit por introducidos. (RF-3..RF-5, RF-10, RF-11, RF-15, RF-17) [application · dev-productivity-suite]
- [x] T8. Opciones `--changed` y `--base`, bloque `Avisos`, marcas `(preexistente)`, JSON con campos opcionales y cableado en `main.ts`. (RF-9, RF-12, RF-16, RF-17) [infrastructure · dev-productivity-suite]

### B5 — Demo y humo
Tasks: T9 · Depends on: B1..B4.
Done when: la demo manual de la spec funciona y se mide el humo de NFR-1.
Read: criterios de cierre de la spec.
Preserve: contrato de salida.
Verify: demo manual con deuda vieja y un cambio nuevo; humo con 2 000 archivos; `yarn lint` (config previa rota, diferida).
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T9. Demo manual y prueba de humo de NFR-1; registrar evidencia. (RF-12, RF-15) [infrastructure · dev-productivity-suite]

Trace real dependencies; reuse valid evidence. No time-box/internal-task stops. Decisions/blockers/restricted checks→owner; [x] needs evidence, every commit approval. Final full spec/required plan/diff/integration review; owner accepts each slice.
