# Tasks — 003-check-code-rules
## Resume state
Stage: Verify (código en verde, revisión independiente en curso) · Approvals: spec aprobada 2026-11-30; plan (D1..D8) y bloques B1..B5 aprobados 2026-11-30.
Authorized blocks: B1..B5 · Current block: — · Current task: —.
Pending/blockers: (1) `yarn.lock` sin actualizar por `typescript` como dependencia de runtime (HU-2, lo ejecuta el dueño). (2) `yarn lint` del repo sigue con la config rota previa (diferido). (3) Aceptación del slice por el dueño · Next step: revisión independiente, luego la aceptación.
Review stations: pendiente (sdd-reviewer, architecture-reviewer, security) · Approval decision: needs human.
References: `spec.md` (clarificación ronda 1), `plan.md`, `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md`.
Dependencies checked: único consumidor de los puertos de check es `src/main.ts`; el contrato JSON no cambia respecto de HU-2.
Freeze: base e901100 · test(red) 5650984754ff7347f3f3ad6843f7bfef3dc81e00; rutas `src/**/__tests__/**/*.ts`, `src/**/*.test.ts`, `src/**/*.spec.ts`.

## Functional blocks
### B1 — Config de las reglas de código (RF-16, RF-17)
Tasks: T1, T2 · Depends on: —.
Done when: los configs inválidos de los tipos nuevos dan exit 2 con ruta y los válidos cargan con `message`, `hint`, `adr` y `severity`.
Read: RF-16, RF-17 y escenarios; plan (Data model, D4, D8).
Preserve: errores y tipos de 001 y 002; sin respaldo silencioso.
Verify: RF-16.*, RF-17.E1/F1; regresión de los tests del loader de HU-1 y HU-2.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T1. Tipos `ForbiddenCodeRule` y `RequiredCodeRule` y ramas `if/then` del esquema con `forbid` y `require` cerrados. (RF-16) [domain/infrastructure · dev-productivity-suite]
- [x] T2. Validación semántica de nombres, directivas, valores de `export`, convenciones o globs de `exports`, `import` y `call`, y normalización. (RF-16, RF-17) [infrastructure · dev-productivity-suite]

### B2 — Hechos del código y nombres (RF-4, RF-5, RF-6, RF-8, RF-14, RF-15)
Tasks: T3, T4, T5 · Depends on: B1 (tipos).
Done when: el analizador entrega directivas, llamadas, `new`, accesos, exports e imports de un archivo real y un archivo ilegible, enorme o fuera del repo produce `parse-error` una sola vez.
Read: RF-4, RF-5, RF-6, RF-8, RF-14, RF-15 y escenarios; plan (Algorithms, D1..D3, D5..D7).
Preserve: INV-3 e INV-5; los análisis de imports de HU-2 y sus tests.
Verify: RF-4.*, RF-5.*, RF-6.*, RF-8.*, RF-14.*, RF-15.*; regresión de los tests de HU-2.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T3. Puerto `CodeAnalyzer` y `analyze` en el contexto con caché y `parse-error` compartido. (RF-15) [domain · dev-productivity-suite]
- [x] T4. Función compartida de imports y `TypeScriptCodeAnalyzer` con una pasada por el AST. (RF-4, RF-5, RF-6, RF-8, RF-14) [infrastructure · dev-productivity-suite]
- [x] T5. `code-names`: coincidencia por segmentos y convenciones de export. (RF-4, RF-10) [domain · dev-productivity-suite]

### B3 — forbidden-code (RF-1, RF-2, RF-3, RF-7)
Tasks: T6 · Depends on: B1, B2.
Done when: cada ocurrencia prohibida se reporta con archivo y línea y los tipos se combinan en una regla.
Read: RF-1, RF-2, RF-3, RF-5, RF-6, RF-7 y escenarios.
Preserve: INV-1..INV-5; el contrato de salida de HU-2.
Verify: RF-1.*, RF-2.*, RF-3.*, RF-7.*, y los hallazgos de RF-5.H1/RF-6.H1 en la regla.
Reviewers: sdd-reviewer + architecture-reviewer.
- [x] T6. Regla `forbidden-code` y su registro. (RF-1, RF-2, RF-3, RF-5, RF-6, RF-7) [domain · dev-productivity-suite]

### B4 — required-code (RF-9..RF-13)
Tasks: T7 · Depends on: B1, B2.
Done when: se reporta cada exigencia incumplida con su línea y todas se exigen a la vez.
Read: RF-9..RF-13 y escenarios.
Preserve: INV-1..INV-5.
Verify: RF-9.*, RF-10.*, RF-11.*, RF-12.*, RF-13.*.
Reviewers: sdd-reviewer + architecture-reviewer.
- [x] T7. Regla `required-code` y su registro. (RF-9, RF-10, RF-11, RF-12, RF-13) [domain · dev-productivity-suite]

### B5 — Cableado, demo y humo (RF-17)
Tasks: T8 · Depends on: B1, B2, B3, B4.
Done when: la demo manual de la spec funciona y se mide el humo de NFR-1.
Read: RF-17 y escenarios; plan (Contracts).
Preserve: contrato de salida y exits 0/1/2.
Verify: RF-17.*; regresión completa; demo manual y humo; `yarn lint` y `yarn build` (build lo corro yo; lint tiene config previa rota, diferida).
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T8. Cablear `TypeScriptCodeAnalyzer` en `CheckCommandPorts` y `main.ts`. (RF-17) [infrastructure · dev-productivity-suite]

Trace real dependencies; reuse valid evidence. No time-box/internal-task stops. Decisions/blockers/restricted checks→owner; [x] needs evidence, every commit approval. Final full spec/required plan/diff/integration review; owner accepts each slice.
