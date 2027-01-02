# Tasks — 017-plugin-create

## Resume state
Stage: Build · Approvals: spec aprobada; plan, tareas y commits locales aprobados (dueño, 2027-01-02).
Authorized blocks: B1–B2 · Current block: B2 · Current task: cierre.
Pending/blockers: ninguno · Next step: ninguno; archivado (2027-01-02). La demostración queda diferida a 018.
Review stations: spec revisada por el autor; código con sdd-reviewer y architecture-reviewer · Approval decision: aprobado.
References: `spec.md`, `plan.md`, `specs/capabilities/plugins/spec.md`, `specs/constitution.md`.
Dependencies checked: `install-plugin.ts`, `FileSystemPluginOperations.ts`, `commands/plugin/plugin.ts` (2027-01-02).
Freeze: `src/__tests__/017-*.test.ts` en sus commits `test(red)`.

## Functional blocks
### B1 — Comprobar un plugin (RF-7, RF-8, RF-9, RF-10)
Tasks: T1–T3 · Depends on: nada.
Done when: `plugin test` aprueba un plugin válido sin tocarlo y falla con la causa y el código correctos.
Read: esos RF, INV-2, INV-3; plan «Algorithms».
Preserve: `plugin install` y `update` sin cambios de comportamiento.
Verify: sus escenarios y `yarn test src/__tests__/016-`.
Reviewers: sdd-reviewer.
- [x] T1. Tests en rojo de B1. [test]
- [x] T2. Mover las comprobaciones y el límite a módulos compartidos, sin cambiar comportamiento. (RF-9, RF-10) [application, infrastructure]
- [x] T3. Caso de uso y subcomando `plugin test`. (RF-7 a RF-10) [application, infrastructure]

### B2 — Crear un plugin (RF-1, RF-2, RF-3, RF-4, RF-5, RF-6)
Tasks: T4–T6 · Depends on: B1 (RF-5 se comprueba con `plugin test`).
Done when: el plugin creado pasa `plugin test` y su comando de ejemplo responde.
Read: esos RF, INV-1; plan «Data model» y «Algorithms».
Preserve: `create project` y `templates/`.
Verify: sus escenarios, `yarn test src`, contenido del paquete.
Reviewers: sdd-reviewer, architecture-reviewer.
- [x] T4. Tests en rojo de B2. [test]
- [x] T5. Plantilla, puerto, adaptador y `plugin create`. (RF-1 a RF-6) [domain, application, infrastructure]
- [x] T6. README y `files` de `package.json`. [docs]

## Cierre
Suite completa, build, lint, comprobadores y demostración manual (tuya) de crear, comprobar, instalar y ejecutar.

Desviación del plan: la plantilla vive en `lib/plugin-template/`, no en `plugin-template/`, porque el arnés congelado de 016 ya copia `lib/`.
