# Tasks — 001-devbooster-check-core
## Resume state
Stage: Build (código escrito, tests sin ejecutar) · Approvals: spec, plan (D1..D6) y bloques aprobados 2026-11-30; `test(amend)` 028df26 sin aprobación citada.
Authorized blocks: B1..B4 · Current block: B4 · Current task: T9 escrito, sin verificar.
Pending/blockers: (1) `yarn install` denegado por el clasificador de permisos: sin `node_modules` no corren tests, `tsc` ni lint; ningún bloque puede darse por verde. (2) `check-frozen-tests` falla: 028df26 cambió dos tests sin `AMEND-*` citado (ver Delivery evidence). (3) `check-branch-trace` falla solo en `DevBoosterCLI.test.ts:34` (test sin cita RF/INV). (4) `yarn.lock` sin actualizar para `picomatch` · Next step: el dueño ejecuta `yarn install`, `yarn test`, `yarn lint`, `yarn build`; decide la enmienda de tests.
Review stations: pendiente (sdd-reviewer, architecture-reviewer, security) · Approval decision: needs human.
References: spec.md (clarificación ronda 1), plan.md, `specs/baselines/cli.md`, `specs/constitution.md`.
Dependencies checked: consumidores de `supports` en rigorkit (handshake `devbooster-supports-v1` conservado por `supports.ts`); `create`, `code` y `git` conservan su exit por el test D4 (sin ejecutar).
Freeze: base 1bac752af1650feb18e70d88d973da87fd2f80a1 · test(red) c8247512b62013bf89825e0649fcab3130365610 · rutas `src/**/__tests__/**/*.ts`, `src/**/*.test.ts`, `src/**/*.spec.ts`.

## Functional blocks
### B1 — Evaluar reglas `file-naming` y decidir el resultado (RF-1, RF-6, RF-7, RF-8, RF-9, RF-10, RF-11, RF-14)
Tasks: T1, T2, T3 · Depends on: —.
Done when: con puertos falsos, el caso de uso devuelve hallazgos ordenados, resumen y exit 0/1 para los escenarios de esos RF.
Read: RF-6..11 y RF-14 con sus escenarios; plan (Algorithms, D1, D6).
Preserve: dominio sin imports de infraestructura (constitución 1); sufijo `.js` en imports (2).
Verify: escenarios RF-6.*, RF-7.H1/E1, RF-9.H1/E1, RF-10.*, RF-11.H1/E1, RF-14.*, RF-1.H1/E2 en verde; `check-scenarios.mjs` los encuentra.
Reviewers: sdd-reviewer + architecture-reviewer.
- [ ] T1. Entidades `Finding`, `Severity`, `CheckSummary`, `CheckConfig`, `FileNamingRule` y puertos `RepositoryFiles` y `PathMatcher`. (RF-9, RF-14) [domain · dev-productivity-suite]
- [ ] T2. Función pura `file-naming` (include, exclude, patrones, mensaje, sugerencia con patrones en orden declarado). (RF-6, RF-7) [domain · dev-productivity-suite]
- [ ] T3. Caso de uso `run-check`: evalúa todas las reglas, ordena por unidades de código, resume por severidad y calcula 0/1. (RF-1, RF-8, RF-10, RF-11, RF-14) [application · dev-productivity-suite]
      T3 depende de T1 y T2; el adaptador de `picomatch` (D1) entra en B1 solo para el test de T2.

### B2 — Cargar y validar el config con todos los errores (RF-2, RF-3, RF-4, RF-7, RF-8, RF-9)
Tasks: T4, T5 · Depends on: B1 (tipos).
Done when: config ausente, ilegible o inválido produce la lista completa de errores con ruta y ninguna regla se evalúa.
Read: RF-2..4 y escenarios; plan (Data model, D3, D5, D6).
Preserve: sin respaldo silencioso (a diferencia de `ConfigValidator.ts:19-31`); no tocar `booster.schema.json` ni `ConfigValidator`.
Verify: RF-2.*, RF-3.*, RF-4.*, RF-7.F1, RF-8.F1, RF-9.F1 y RF-4.S1 en verde; regresión: tests existentes de `Project` siguen verdes.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [ ] T4. `check.schema.json` y su inclusión en `files` de `package.json`. (RF-4, RF-9) [infrastructure · dev-productivity-suite]
- [ ] T5. `CheckConfigLoader`: resuelve la ruta (`--config` respecto al directorio de trabajo, o la raíz), lee YAML, valida con AJV, rechaza ids duplicados y patrones inválidos (D6), acumula errores con ruta. (RF-2, RF-3, RF-4, RF-7, RF-8, RF-9) [infrastructure · dev-productivity-suite]
      T5 necesita aprobación de D3 y D5.

### B3 — Listar archivos versionados con Git sin ejecutar código ajeno (RF-1, RF-5)
Tasks: T6 · Depends on: B1 (puerto).
Done when: en un repo temporal real se listan rastreados y nuevos no ignorados, un directorio sin Git y un fallo de Git dan error, y los argumentos de git incluyen `core.fsmonitor=false`.
Read: RF-1, RF-5 y escenarios; plan (D2).
Preserve: INV-1 (solo lectura) e INV-3 (sin código del proyecto).
Verify: RF-1.E1/F1/S1, RF-5.* y test de argumentos en verde.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [ ] T6. `GitRepositoryFiles` con `rev-parse` y `ls-files -z --cached --others --exclude-standard`; enlaces simbólicos solo por nombre. (RF-1, RF-5) [infrastructure · dev-productivity-suite]

### B4 — Comando `devbooster check`, formatos y handshake (RF-3, RF-10, RF-11, RF-12, RF-13, RF-15, RF-16, RF-17)
Tasks: T7, T8, T9 · Depends on: B1, B2, B3.
Done when: la demo manual de la spec funciona y todos los escenarios de salida y de `supports` están en verde.
Read: RF-12..17 y escenarios; plan (Contracts, D4, riesgos de `supports` y `exitOverride`).
Preserve: exit de `create`, `code` y `git` sin cambios; handshake `devbooster-supports-v1` (constitución 5).
Verify: RF-12.*, RF-13.*, RF-15.*, RF-16.*, RF-17.*, RF-6.S1; regresión de `create` con opción inválida (sigue en 1); demo manual y humo de NFR-1 registrados; `yarn lint` y `yarn build` los corre el dueño.
Reviewers: sdd-reviewer + architecture-reviewer + security.
- [ ] T7. `executeCheck(options, ports, io)`: formatos texto y JSON, canales de salida, escape de nombres, exit 2 ante cualquier excepción. (RF-12, RF-13, RF-15, RF-16) [infrastructure · dev-productivity-suite]
- [ ] T8. Registrar `check` en commander con `--config` y `--format`, `exitOverride` y mapeo a exit 2 solo para `check`; cablear los puertos en `main.ts`. (RF-3, RF-10, RF-11, RF-15) [infrastructure · dev-productivity-suite]
- [ ] T9. `supports check` en `main.ts`. (RF-17) [infrastructure · dev-productivity-suite]
      T8 y T9 tocan `main.ts`, que es crítico para el handshake con rigorkit: probar T9 antes que T8.

Trace real dependencies; reuse valid evidence. No time-box/internal-task stops. Decisions/blockers/restricted checks→owner; [x] needs evidence, every commit approval. Final full spec/required plan/diff/integration review; owner accepts each slice.
