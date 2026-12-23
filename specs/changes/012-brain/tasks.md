# Tasks — 012-brain
## Resume state
Stage: Build · Approvals: spec aprobada por el dueño el 2026-12-22; plan y bloques aprobados el 2026-12-22 («continua»).
Authorized blocks: B1 a B4 («sigue hasta que todo esté listo», 2026-12-22) · Current block: B4 · Current task: T9.
Pending/blockers: T5 y T9 (dueño), commits, contrato de plantillas con B1 de Second Brain · Next step: decisiones del dueño (abajo) y T9.
Review stations: clarificación, dos rondas de sdd-reviewer; código: sdd-reviewer (dos pasadas), security, architecture · Approval decision: pending.
Decisiones del dueño: (a) sucesora enlazada por nombre de archivo (`[[build-once]]` con otro título) hoy es «no disponible»; (b) la desviación del principio 3 (`brain` se atiende en `main.ts`); (c) el ranking usa raíces de 6 letras, palabras vacías y pesos por tipo y estado, que RF-6 no describe.
Hallazgos bajos sin corregir (segunda revisión): wikilink sin comillas con coma, `|` o `#`; `reemplazada_por: []` cuenta como declarada; tags y alias sin el límite de marcas combinantes; el error al listar la raíz no indica las tres formas de configurar.
References: `spec.md`, `plan.md`, `specs/constitution.md`, `specs/learnings/001-epipe-*`, `004-*`.
Configuración: `.rigorkit/project.yaml`, schema 1, lane software.
Dependencies checked: `supports.ts`, `DevBoosterCLI.ts`, `main.ts`, `ConfinedFileReader.ts`, `package.json` (`files`).
Freeze: base `6e744d3`; rojo `bbfef2e` (documentos `16d21a8`).
Rutas: `src/domain/brain/access.test.ts`, `src/infrastructure/brain/FileSystemVault.test.ts`, `src/infrastructure/brain/vault-location.test.ts`.
Rojo (2026-12-22): `yarn test src/domain/brain src/infrastructure/brain` → 43 fallos por aserción, 9 en verde (casos «excluida», que el andamiaje devuelve siempre).
Andamiaje sin comportamiento: `access.ts`, `VaultSource.ts`, `FileSystemVault.ts`, `vault-location.ts`.
B1 en verde: 52/52.
RF-3.F1, RF-3.S2 y RF-4.E1 se prueban en B2/B3 porque son de comando.

## Functional blocks
### B1 — Acceso al vault sin fugas (RF-1, RF-2, RF-3, RF-4, RF-5, RF-22, RF-23)
Tasks: T1, T2 · Depends on: nada.
Done when: con un vault sintético se obtiene solo lo consultable para cada ámbito, y la ruta del vault sale de las tres fuentes con sus errores.
Read: spec Definiciones, INV-1 a 5; plan Algoritmos (acceso) y Seguridad.
Preserve: INV-1; ningún archivo no consultable se abre.
Verify: escenarios RF-1 a RF-5, RF-22, RF-23 a nivel de adaptador; lecturas registradas.
Reviewers: sdd-reviewer, security.
- [x] T1. Tests rojos de acceso, adaptador y ubicación del vault. (RF-1..5, 22, 23) [test · dev-productivity-suite]
- [x] T2. `access`, `VaultSource`, `FileSystemVault`, `vault-location` y `brain.schema.json`. (RF-1..5, 22, 23) [code · dev-productivity-suite]

### B2 — Buscar (RF-6 a RF-11, RF-18, RF-19, RF-20, RF-21)
Tasks: T3, T4, T5 · Depends on: B1.
Done when: `devbooster brain search` cumple el contrato en texto y JSON, y `supports brain` responde.
Read: plan Contratos y Algoritmos (ranking).
Preserve: handshake actual de `supports`; códigos de salida de los demás comandos.
Verify: escenarios de RF-6 a 11 y 18 a 21 para `search`; regresión de `supports`.
Reviewers: sdd-reviewer, architecture-reviewer, security.
- [x] T3. Tests rojos de nota, ranking y CLI de `search`. (RF-6..11, 18..21) [test · dev-productivity-suite]
- [x] T4. Parser, ranking, consulta, comando, formato y registro. (RF-6..11, 18..21) [code · dev-productivity-suite]
- [ ] T5. Dueño: compilar y correr las 25 preguntas de B0 antes de B3. (Acceptance) [owner · vault]

### B3 — Leer (RF-12 a RF-17, y RF-19, RF-21, RF-22 para `read`)
Tasks: T6, T7 · Depends on: B2.
Done when: `read` devuelve condiciones, secciones o la nota completa, y distingue ausencia, ambigüedad y sección inexistente.
Read: spec tabla de encabezados; plan Contratos.
Preserve: INV-2, INV-3 en candidatas y sucesoras.
Verify: escenarios de RF-12 a 17 y los de `read`; flujo `search` → `read`.
Reviewers: sdd-reviewer, architecture-reviewer, security.
- [x] T6. Tests rojos de secciones, resolución y CLI de `read`. (RF-12..17) [test · dev-productivity-suite]
- [x] T7. Resolución, sucesoras, consulta y comando. (RF-12..17) [code · dev-productivity-suite]

### B4 — Documentación y aceptación (todos los RF)
Tasks: T8, T9, T10 · Depends on: B3.
Done when: README documenta `brain`, pasan las suites acotadas, `check-scenarios --strict` y la traza de rama, y el dueño acepta.
Read: plan Riesgos.
Preserve: fixtures sintéticos (NFR-3).
Verify: comprobaciones mecánicas; revisión combinada; NFR-1 y demo.
Reviewers: sdd-reviewer, architecture-reviewer, security.
- [x] T8. README y ayuda del comando. [docs · dev-productivity-suite]
- [ ] T9. Dueño: NFR-1, demo, B0 final, lint y build. [owner · dev-productivity-suite]
- [ ] T10. Evidencia en la spec, aceptación y archivo. [docs · dev-productivity-suite]
