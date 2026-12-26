# Tasks — 014-convenciones-frontend
## Resume state
Stage: build · Approvals: spec aprobada 2026-12-25 (ver `spec.md`, Approval y Clarification 2).
Authorized blocks: B1, B2, B3 · Current block: B1 · Current task: T1.
Pending/blockers: ninguno · Next step: tests en rojo.
Review stations: pendiente (QA y seguridad) · Approval decision: pendiente.
References: `spec.md`, `plan.md`.
Dependencies checked: pendiente.
Freeze: base `b577d3d`; red pendiente.

## Functional blocks
### B1 — Un proyecto Next o React nace y se mantiene con la disposición acordada (RF-1..RF-9)
Tasks: T1, T2, T3 · Depends on: —.
Done when: `next` y `react` generados dan cero hallazgos y cada violación de la spec bloquea.
Read: spec RF-1..RF-9; `builtin.ts`; `templates/{next,react}`; `addons/jest`.
Preserve: INV-3, INV-4, INV-5; 006 (cada regla con un caso que falla y uno que pasa).
Verify: `yarn test src/__tests__/014-conventions.test.ts`, `yarn test src`.
Reviewers: sdd-reviewer.
- [ ] T1. Tests de RF-1..RF-9 en rojo. (RF-1..RF-9) [test]
- [ ] T2. Reglas de los presets `next` y `react`. (RF-3..RF-9) [infrastructure]
- [ ] T3. Mover las plantillas y sus tests bajo `src/presentation/`; `test(amend)` de los casos de la 013. (RF-1, RF-2) [templates]

### B2 — Un proyecto nuevo fija su versión (RF-10, RF-16)
Tasks: T4, T5 · Depends on: —.
Done when: la configuración generada lleva la versión exacta, salvo dentro de un repositorio, donde se avisa.
Read: spec RF-10, RF-16; `create-project.ts`, `plan-project-files.ts`.
Preserve: 013 RF-21.E1 (sin checks, sin avisos) y el orden de Git.
Verify: `yarn test src/__tests__/014-pinned-version.test.ts`, `yarn test src/application`.
Reviewers: sdd-reviewer.
- [ ] T4. Tests de RF-10 y RF-16 en rojo. [test]
- [ ] T5. Fijar la versión y avisar. [application · infrastructure]

### B3 — Cada proyecto se revisa con la versión que fija (RF-11..RF-15)
Tasks: T6, T7 · Depends on: B2.
Done when: los cinco comandos ejecutan la versión pedida y nada que no esté instalado.
Read: spec RF-11..RF-15, INV-1, INV-2; `main.ts`, `version.ts`, `ConfigResolver.ts`.
Preserve: el comportamiento de hoy sin `version` o sin configuración; códigos de salida 2 de uso.
Verify: `yarn test src/__tests__/014-pinned-version.test.ts`, prueba manual con la CLI compilada.
Reviewers: sdd-reviewer, security-reviewer.
- [ ] T6. Tests de RF-11..RF-15 en rojo. [test]
- [ ] T7. Elegir y ejecutar la versión. [domain · infrastructure · main]
