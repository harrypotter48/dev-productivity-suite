# Tasks — 002-check-structure-rules
## Resume state
Stage: Verify (código en verde, revisión independiente en curso) · Approvals: spec aprobada 2026-11-30; plan (D1..D8) y bloques B1..B5 aprobados 2026-11-30.
Authorized blocks: B1..B5 · Current block: — · Current task: —.
Pending/blockers: (1) `yarn.lock` sin actualizar: `typescript` pasó de devDependencies a dependencies (lo ejecuta el dueño: `yarn install`). (2) `yarn lint` del repo sigue con la config rota previa (diferido). (3) Aceptación del slice por el dueño · Next step: revisión independiente, luego la aceptación.
Review stations: pendiente (sdd-reviewer, architecture-reviewer, security) · Approval decision: needs human.
References: `spec.md` (clarificación ronda 1), `plan.md`, `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md`.
Dependencies checked: único consumidor de los puertos de check es `src/main.ts`; el contrato JSON lo consumirán qagate y rigorkit (campo `adr` opcional).
Freeze: base 215fcff7cdb65603e3d8a6ebed2f3e2e0e1d1613 · test(red) 2608c7afc772e0e7e7e2752600f8c7eb8984019f; rutas `src/**/__tests__/**/*.ts`, `src/**/*.test.ts`, `src/**/*.spec.ts`.

## Functional blocks
### B1 — Mensajes, decisión y despacho por tipo (RF-1, RF-2, RF-3, RF-15)
Tasks: T1, T2, T3 · Depends on: —.
Done when: cualquier regla usa `message`/`hint`/`adr` cuando existen, el despacho por tipo funciona con `file-naming` y la salida muestra `adr`.
Read: RF-1..3, RF-15 y escenarios; plan (Structure, D7).
Preserve: salida y exits de 001 (incluido RF-13.H1 de 001); dominio sin imports de infraestructura.
Verify: RF-1.H1/E1, RF-2.H1/E1, RF-3.H1/E1/S1, RF-15.H1/E1; regresión de los 69 tests de 001.
Reviewers: sdd-reviewer + architecture-reviewer.
- [x] T1. `Finding.adr`, `RuleBase`, constructor de hallazgos y adaptación de `file-naming`. (RF-1, RF-2, RF-3) [domain · dev-productivity-suite]
- [x] T2. Registro de evaluadores por tipo, contexto de ejecución y desempate por mensaje en `runCheck`. (RF-15) [application · dev-productivity-suite]
- [x] T3. Línea `Decisión: <adr>` en texto y campo `adr` en JSON. (RF-3) [infrastructure · dev-productivity-suite]

### B2 — Config de los tipos nuevos (RF-14, RF-1, RF-2, RF-3, RF-15)
Tasks: T4, T5 · Depends on: B1 (tipos).
Done when: configs inválidos de cualquier regla dan exit 2 con ruta y los válidos cargan con los tipos nuevos.
Read: RF-14 y las F1 de RF-1..3, RF-15; plan (Data model, D6).
Preserve: errores de 001 con su ruta; sin respaldo silencioso.
Verify: RF-14.*, RF-1.F1, RF-2.F1, RF-3.F1, RF-15.F1; regresión de los tests del loader de 001.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T4. Esquema por tipo con `if/then`. (RF-14, RF-15) [infrastructure · dev-productivity-suite]
- [x] T5. Validación semántica de `folders`, `from`, `to`, `except`, `require`, `message`, `hint`, `adr` y normalización. (RF-14, RF-1, RF-2, RF-3) [infrastructure · dev-productivity-suite]

### B3 — folder-structure (RF-4, RF-5, RF-6)
Tasks: T6 · Depends on: B1, B2.
Done when: se reportan las entradas faltantes por carpeta con las reglas de RF-5 y RF-6.
Read: RF-4..6 y escenarios.
Preserve: INV-1 y INV-3 (solo nombres de rutas, sin leer archivos).
Verify: RF-4.H1/E1/E2/F1, RF-5.*, RF-6.*.
Reviewers: sdd-reviewer + architecture-reviewer.
- [x] T6. Función pura `folder-structure` y su registro. (RF-4, RF-5, RF-6) [domain · dev-productivity-suite]

### B4 — Leer y analizar código (RF-8, RF-9, RF-12, RF-13)
Tasks: T7, T8, T9 · Depends on: B1.
Done when: se extraen imports (las cuatro formas), se resuelven rutas, alias y paquetes, y un archivo ilegible, enorme o fuera del repo produce `parse-error`.
Read: RF-8, RF-9, RF-12, RF-13 y escenarios; plan (Algorithms, D1..D5).
Preserve: INV-3 (nunca ejecutar código del proyecto) e INV-5.
Verify: RF-8.*, RF-9.*, RF-12.*, RF-13.*, y que `typescript` solo se carga con una regla de código (D3).
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T7. Puertos `FileReader`, `ImportParser`, `ModuleResolver` y `ConfinedFileReader`. (RF-9, RF-13) [domain · infrastructure]
- [x] T8. `TypeScriptImportParser` con carga diferida, límite de tamaño y captura de desbordamiento. (RF-8, RF-12, RF-13) [infrastructure · dev-productivity-suite]
- [x] T9. `TsconfigModuleResolver` con `extends`, `paths` y paquetes. (RF-9) [infrastructure · dev-productivity-suite]
      T9 necesita aprobación de D1.

### B5 — import-boundaries y cableado (RF-7, RF-10, RF-11, RF-13, RF-15)
Tasks: T10, T11 · Depends on: B1, B2, B4.
Done when: la demo manual de la spec funciona y se mide el humo de NFR-1.
Read: RF-7, RF-10, RF-11, RF-13 y escenarios; plan (Algorithms).
Preserve: contrato de salida de 001; exits 0/1/2.
Verify: RF-7.*, RF-10.*, RF-11.*, RF-13.E1, RF-15.H1; regresión completa; demo manual y humo; `yarn lint` y `yarn build` los corre el dueño.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T10. Regla `import-boundaries` con `except`, caché de análisis y `parse-error` único por archivo. (RF-7, RF-10, RF-11, RF-13) [domain · dev-productivity-suite]
- [x] T11. Cablear lector, analizador y resolvedor en `CheckCommandPorts` y `main.ts`. (RF-7) [infrastructure · dev-productivity-suite]

Trace real dependencies; reuse valid evidence. No time-box/internal-task stops. Decisions/blockers/restricted checks→owner; [x] needs evidence, every commit approval. Final full spec/required plan/diff/integration review; owner accepts each slice.
