# Tasks — 006-check-presets
## Resume state
Stage: Verify (código en verde, revisión independiente en curso) · Approvals: spec aprobada 2026-11-30; plan (D1..D11) y bloques B1..B5 aprobados 2026-11-30.
Authorized blocks: B1..B5 · Current block: — · Current task: —.
Pending/blockers: (1) `yarn lint` del repo sigue con la config rota previa (diferido). (2) Tu prueba de todas las reglas · Next step: revisión independiente, luego la aceptación.
Review stations: pendiente (sdd-reviewer, architecture-reviewer, security) · Approval decision: needs human.
References: `spec.md` (clarificación ronda 1), `plan.md`, `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md`.
Dependencies checked: único consumidor de los puertos de check es `src/main.ts`; el contrato JSON de `check` solo gana campos opcionales; qagate (BP-41) ejecutará un solo `check` desde la raíz.
Freeze: base c00db5a051aa99d8493519bd313741598d690b74 · test(red) 1885a40570e9a28f1980ca5a199a2898c91d0612; rutas `src/**/__tests__/**/*.ts`, `src/**/*.test.ts`, `src/**/*.spec.ts`.

## Functional blocks
### B1 — Config extendido: off, extends, version y tests (RF-5, RF-8, RF-13, RF-17 validación)
Tasks: T1, T2 · Depends on: —.
Done when: el esquema acepta `severity: off`, `extends`, `version` y `tests`; `off` exige `reason`; un `tests` mal formado da exit 2 con ruta.
Read: RF-5, RF-13, RF-17 y escenarios; plan (Data model, D4, D6).
Preserve: errores y tipos de HU-1 a HU-6; sin respaldo silencioso.
Verify: RF-5.F1, RF-13.F1/E1/S1 (lógica de versión), RF-17.*; regresión de los tests del loader anteriores.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T1. Esquema (`off`, `extends`, `version`, `tests`), tipos (`off`, `tests`, `ConfigScope`) y normalización. (RF-5, RF-17) [domain/infrastructure · dev-productivity-suite]
- [x] T2. `satisfiesVersion` y validación semántica de `off` sin motivo, `tests` (rutas virtuales seguras) y `version`. (RF-5, RF-13, RF-17) [domain/infrastructure · dev-productivity-suite]

### B2 — Resolución de configs y presets (RF-1, RF-3, RF-4, RF-7, RF-8, RF-9, RF-10, RF-11, RF-12, RF-13)
Tasks: T3, T4, T5 · Depends on: B1.
Done when: dado el repo se obtienen los ámbitos con sus reglas efectivas, capas y directorios pisados, y los errores de presets, ciclos, rutas y versión salen con exit 2.
Read: RF-1, RF-3, RF-4, RF-7..RF-13 y escenarios; plan (Algorithms, D1, D5).
Preserve: INV-3 e INV-5; la lectura solo de archivos listados por Git.
Verify: RF-1.*, RF-3.*, RF-4.*, RF-7.*, RF-8.*, RF-9.*, RF-10.*, RF-11.*, RF-12.*, RF-13.H1.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T3. Función pura `layers`: fusión por `id`, tipo coherente, ámbitos y directorios pisados. (RF-3, RF-4, RF-5) [application · dev-productivity-suite]
- [x] T4. Presets integrados (`react`, `react-next`, `react-vite`) con sus `tests`. (RF-11, RF-12) [infrastructure · dev-productivity-suite]
- [x] T5. `ConfigResolver`: descubrimiento, lectura confinada, `extends` con ciclos y tope, presets por ruta y validación de documentos. (RF-1, RF-7..RF-10, RF-13) [infrastructure · dev-productivity-suite]

### B3 — Evaluación por ámbitos y --package (RF-2, RF-3, RF-6, RF-10, RF-19)
Tasks: T6, T7 · Depends on: B2.
Done when: cada ámbito evalúa solo sus archivos con rutas relativas, los hallazgos salen con rutas desde la raíz y los avisos llevan su capa; `--package` acota la ejecución.
Read: RF-2, RF-3, RF-6, RF-19 y escenarios; plan (Algorithms, D2, D3, D10, D11).
Preserve: salida y exits de HU-1 a HU-6 con un solo config.
Verify: RF-2.*, RF-3.*, RF-6.*, RF-19.*; regresión completa.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T6. `runChecks` por ámbitos con contexto compartido y vista derivada por regla; `runCheck` como envoltorio. (RF-2, RF-3, RF-19) [application · dev-productivity-suite]
- [x] T7. Adopción por instancia con `layer` y `--package`. (RF-6, RF-10) [application · dev-productivity-suite]

### B4 — Comandos config, list rules, explain y test-rules (RF-14..RF-18)
Tasks: T8, T9, T10 · Depends on: B1, B2.
Done when: los cuatro comandos funcionan con texto y JSON y respetan sus códigos de salida.
Read: RF-14..RF-18 y escenarios; plan (Contracts, D7..D9).
Preserve: INV-1 y INV-3; el comando `list` de plantillas sin argumento.
Verify: RF-14.*..RF-18.*.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T8. Catálogo de los 10 tipos, `list rules` y `explain`. (RF-15, RF-16) [domain/infrastructure · dev-productivity-suite]
- [x] T9. `effective-rules` y el comando `config`. (RF-14) [application/infrastructure · dev-productivity-suite]
- [x] T10. `test-rules` con casos en memoria. (RF-17, RF-18) [application/infrastructure · dev-productivity-suite]

### B5 — Cableado, demo y humo (RF-19)
Tasks: T11 · Depends on: B1..B4.
Done when: `check` usa el resolvedor, los comandos están registrados, la demo manual funciona y se mide el humo de NFR-1.
Read: criterios de cierre de la spec.
Preserve: contrato de salida y exits 0/1/2.
Verify: demo manual con monorepo; humo con 20 paquetes; `yarn lint` (config previa rota, diferida).
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T11. Cablear resolvedor, `--package`, comandos y mapeo de exit 2 en `main.ts` y `DevBoosterCLI.ts`; demo y humo. (RF-6, RF-14..RF-19) [infrastructure · dev-productivity-suite]

Trace real dependencies; reuse valid evidence. No time-box/internal-task stops. Decisions/blockers/restricted checks→owner; [x] needs evidence, every commit approval. Final full spec/required plan/diff/integration review; owner accepts each slice.
