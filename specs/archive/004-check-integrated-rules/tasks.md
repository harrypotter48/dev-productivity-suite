# Tasks — 004-check-integrated-rules
## Resume state
Stage: Verify (código en verde, revisión independiente en curso) · Approvals: spec aprobada 2026-11-30; plan (D1..D10) y bloques B1..B6 aprobados 2026-11-30.
Authorized blocks: B1..B6 · Current block: — · Current task: —.
Pending/blockers: (1) `yarn.lock` sin actualizar por `typescript` como dependencia de runtime (HU-2, lo ejecuta el dueño). (2) `yarn lint` del repo sigue con la config rota previa (diferido). (3) Comparar el resultado con los plugins de qagate sobre un repo real (lo hace el dueño al probar) · Next step: revisión independiente, luego la aceptación.
Review stations: pendiente (sdd-reviewer, architecture-reviewer, security) · Approval decision: needs human.
References: `spec.md` (clarificación ronda 1), `plan.md`, plugins y tests de qagate (`testpulse/packages/server/src/infrastructure/plugins/`), `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md`.
Dependencies checked: único consumidor de los puertos de check es `src/main.ts`; el contrato JSON no cambia; qagate (BP-41) consumirá estas reglas después.
Freeze: base 5a6c2f35dc3af40f967d0a7c2a89845bf4c596cc · test(red) d2f039cfc128467b481712661d01deddb6e4261d; rutas `src/**/__tests__/**/*.ts`, `src/**/*.test.ts`, `src/**/*.spec.ts`.

## Functional blocks
### B1 — Config de las reglas integradas (RF-17, RF-18, RF-11.H1)
Tasks: T1, T2 · Depends on: —.
Done when: los configs inválidos de los cinco tipos dan exit 2 con ruta, los válidos cargan con sus defaults y las anclas YAML con `<<` funcionan.
Read: RF-17, RF-18, RF-11 y escenarios; plan (Data model, D5, D6).
Preserve: errores y tipos de 001, 002 y 003; sin respaldo silencioso.
Verify: RF-17.*, RF-18.*, RF-11.H1/E1; regresión de los tests de loader anteriores.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T1. Tipos (`EnvConfig` y las cinco reglas) y ramas `if/then` del esquema con el fragmento compartido de las `env-*`. (RF-17, RF-11) [domain/infrastructure · dev-productivity-suite]
- [x] T2. Validación semántica (rutas seguras, columnas, entornos, alias, `applicationValues`), normalización con defaults y `merge: true` al leer YAML. (RF-17, RF-18) [infrastructure · dev-productivity-suite]

### B2 — Lectura de archivos y de Compose (RF-12, RF-14, RF-16, RF-10, RF-7)
Tasks: T3, T4, T5 · Depends on: B1 (tipos).
Done when: se leen archivos de texto de la lista de Git con errores claros, el analizador entrega los hechos nuevos y el Compose se lee sin filtrar su texto.
Read: RF-7, RF-10, RF-12, RF-14, RF-16 y escenarios; plan (Algorithms, D1..D4, D8).
Preserve: INV-3, INV-5, INV-6; `analyze` y los tests de 002 y 003.
Verify: RF-12.E1/E2/F1, RF-14.F1/S1, RF-16.*, y los hechos de RF-7.H1 y RF-10.H1; regresión completa.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T3. Hechos opcionales `envDestructures`, `stringCalls` y `exportedLiterals` en el puerto y en `TypeScriptCodeAnalyzer`. (RF-7, RF-10) [domain/infrastructure · dev-productivity-suite]
- [x] T4. Puerto `ComposeReader` y `YamlComposeReader`. (RF-12, RF-14) [domain/infrastructure · dev-productivity-suite]
- [x] T5. `readFile` y `compose` en el contexto de ejecución (lista de Git, errores con archivo y motivo). (RF-16) [domain · dev-productivity-suite]

### B3 — workspace-deps (RF-1..RF-6)
Tasks: T6 · Depends on: B1, B2.
Done when: los casos portados de `workspace-dependencies-plugin.spec.ts` pasan con el mismo archivo y línea.
Read: RF-1..RF-6 y escenarios; plan (Algorithms, D9, D10).
Preserve: INV-1..INV-6.
Verify: RF-1.*..RF-6.*.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T6. Regla `workspace-deps` y su registro. (RF-1..RF-6) [domain · dev-productivity-suite]

### B4 — env-declared (RF-7, RF-8, RF-9)
Tasks: T7, T8 · Depends on: B1, B2.
Done when: las lecturas no declaradas y las filas del manifiesto mal formadas se reportan con archivo y línea, sin valores.
Read: RF-7, RF-8, RF-9 y escenarios; plan (Algorithms, D10).
Preserve: INV-6.
Verify: RF-7.*, RF-8.*, RF-9.* y los casos portados correspondientes.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T7. Parser puro del manifiesto con problemas por línea. (RF-9) [domain · dev-productivity-suite]
- [x] T8. Regla `env-declared` y su registro. (RF-7, RF-8, RF-9) [domain · dev-productivity-suite]

### B5 — env-mirror, env-delivery y env-secrets (RF-10..RF-15)
Tasks: T9, T10, T11 · Depends on: B1, B2, B4 (manifiesto).
Done when: los casos portados de `environment-manifest-plugin.spec.ts` pasan y ninguna salida contiene valores secretos ni texto de Compose.
Read: RF-10..RF-15 y escenarios; plan (Algorithms).
Preserve: INV-3, INV-6.
Verify: RF-10.*..RF-15.*.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T9. Regla `env-mirror`. (RF-10, RF-11) [domain · dev-productivity-suite]
- [x] T10. Parser del ejemplo y regla `env-delivery`. (RF-12, RF-13, RF-14) [domain · dev-productivity-suite]
- [x] T11. Regla `env-secrets`. (RF-15) [domain · dev-productivity-suite]

### B6 — Cableado, demo y humo (RF-18)
Tasks: T12 · Depends on: B1..B5.
Done when: la demo manual de la spec funciona, se compara con qagate sobre el mismo repo y se mide el humo de NFR-1.
Read: RF-18 y escenarios; plan (Contracts).
Preserve: contrato de salida y exits 0/1/2.
Verify: RF-18.*; regresión completa; demo manual y humo; `yarn lint` (config previa rota, diferida).
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [x] T12. Cablear `ComposeReader` en `CheckCommandPorts` y `main.ts`. (RF-18) [infrastructure · dev-productivity-suite]

Trace real dependencies; reuse valid evidence. No time-box/internal-task stops. Decisions/blockers/restricted checks→owner; [x] needs evidence, every commit approval. Final full spec/required plan/diff/integration review; owner accepts each slice.
