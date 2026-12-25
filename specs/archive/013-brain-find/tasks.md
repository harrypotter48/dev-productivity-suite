# Tasks — 013-brain-find
## Resume state
Stage: Learn (aceptado por el dueño el 2026-12-25) · Approvals: triage aprobado por el dueño el 2026-12-24; spec aprobada por el dueño el 2026-12-24, después de implementar (pidió terminar sin paradas).
Authorized blocks: B1 · Current block: B1 · Current task: ninguna (implementado).
Pending/blockers: lint, commits (rojo y verde) y comprobación de tests congelados. Demo (2026-12-25): el dueño compiló y ejecutó `brain find` sobre su vault; primera nota numerada, cuatro resumidas, «59 más sin mostrar».
Review stations: sdd-reviewer, architecture-reviewer, security-reviewer sobre el diff · Approval decision: approved (dueño, 2026-12-25).
References: `spec.md`, `specs/capabilities/brain/spec.md`, `specs/constitution.md`.
Dependencies checked: `brain-search.ts`, `brain-read.ts`, `note.ts`, `brain.ts`, `format.ts`, `main.ts:31-34`.
Freeze: sin commits todavía; `brain-find.test.ts` sha256 d6a31939fbec526c6cff68c6fc61d4c047dc4921e4556b276db7b07185892381. Tras el primer rojo (23 fallos por aserción) el test cambió: datos de ranking erróneos y refuerzos pedidos por la revisión.
Evidencia: `yarn test src/infrastructure/cli/commands/brain src/domain/brain src/infrastructure/brain` → 186/186 (2026-12-24). Pendiente del dueño: lint, build y demo.
Hallazgos bajos sin corregir: (re-revisión) los avisos del pie no quitan U+2028/2029; el tope de 200 de la cabecera no tiene un test que lo pruebe; la spec no lista RF-1.S2, RF-4.E2, RF-6.E2 ni RF-6.E3. Anteriores: campos de cabecera pueden imitar separadores « · »; caracteres invisibles (ancho cero, tags Unicode); normalización sin límite en `reemplazada_por`, tags y alias; `## constructor` da un id erróneo; `search` aplica `limit` en el comando y `find` en la consulta.

## Cómo
- `note.ts` guarda las líneas de la conclusión.
- Consulta nueva `brain-find.ts`: carga el vault una vez, ordena con la misma función que `search` y reutiliza la resolución de sucesoras de `read`.
- `format.ts` aplica los recortes solo al texto; `brain.ts` registra `find`.

## Functional blocks
### B1 — Una llamada para buscar y leer (RF-1 a RF-8)
Tasks: T1, T2, T3 · Depends on: nada.
Done when: los escenarios pasan y `search` y `read` no cambian.
Read: spec; capability de brain INV-1 a 6.
Preserve: salidas de `search` y `read`; handshake `supports`.
Verify: suite de `brain` completa, `check-scenarios`, traza y congelado.
Reviewers: sdd-reviewer, architecture-reviewer, security-reviewer.
- [x] T1. Tests rojos de `find`. (RF-1..8) [test · dev-productivity-suite]
- [x] T2. Consulta, formato y comando. (RF-1..8) [code · dev-productivity-suite]
- [x] T3. README. [docs · dev-productivity-suite]
