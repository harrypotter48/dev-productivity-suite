# Tasks — 016-plugins-externos

## Resume state
Stage: Build · Approvals: spec aprobada (dueño, 2027-01-02); plan y tareas aprobados y commits locales autorizados (dueño, 2027-01-02, al fijar el objetivo). Nivel crítico y revisores aprobados.
Authorized blocks: B1–B4 · Current block: B4 · Current task: cierre.
Pending/blockers: ninguno. Base: `origin/main` (2.1.0), rama `feat/016-plugins-externos`.
Decisiones de construcción: `plugin install <origen> [--path <subcarpeta>] [--ref <ref>] [--link]`; es Git un origen con `esquema://` o `usuario@host:`, y carpeta el resto. Límites y transportes viven en `src/domain/plugins/limits.ts`, que los tests reescriben en su copia compilada.
Next step: ninguno; archivado (2027-01-02). La demostración manual queda diferida a 018. El dueño autorizó (2027-01-02) un `test(amend)` de solo comentario en el arnés para la traza.
Revisiones: seguridad B1 (1 medio, 1 bajo) y B3 (2 medios, 6 bajos), QA B1+B2 (5 medios, 5 bajos): corregidos con test, salvo, como límites conocidos, el cerrojo que se da por libre a los 15 minutos y que dos actualizaciones durante un comando largo borren su carpeta.
Desviaciones del plan: la sección de plugins de la ayuda se escribe después de la de commander, no con `addHelpText`; un repositorio que contiene `HOME` no se copia.
Review stations: spec revisada (sdd-reviewer); plan revisado (security-reviewer 1 alto y 6 medios, architecture-reviewer 8 medios), corregido sin segunda pasada · Approval decision: aprobado.
References: `spec.md`, `plan.md`, `specs/constitution.md`.
Freeze: rutas `src/__tests__/016-*.test.ts` y `src/test-support/016-plugin-harness.ts`; hash en cada bloque.

## Functional blocks
### B1 — Instalar desde una carpeta y ejecutar (RF-1, RF-2, RF-7, RF-8, RF-12, RF-13, RF-14)
Tasks: T1–T4 · Depends on: nada.
Done when: un plugin de un monorepo se instala desde su carpeta, se lista y responde a `devbooster <plugin> <comando>`, con el origen borrado.
Read: esos RF e INV-1..5; plan «Data model», «Algorithms», «Contracts».
Preserve: comandos, salidas y códigos del núcleo.
Verify: sus escenarios salvo RF-8.F2 y RF-13.F2, que necesitan ayuda y `supports` (B4); `src/infrastructure/cli/` sin cambios de comportamiento.
Reviewers: sdd-reviewer, architecture-reviewer, security-reviewer.
- [x] T1. Tests en rojo de B1. [test]
- [x] T2. Nombres, protocolo y registro en dominio; `plugin.schema.json` y su validador. (RF-1, RF-7, RF-13) [domain, infrastructure]
- [x] T3. Registro en disco, instalación desde carpeta y construcción; `plugin install` y `list`. (RF-2, RF-8) [application, infrastructure]
- [x] T4. Proceso del plugin y despacho en `main`. (RF-12, RF-13, RF-14) [infrastructure]

### B2 — Nada se queda colgado ni a medias (RF-15, RF-18, RF-19)
Tasks: T5, T6 · Depends on: B1.
Done when: los límites, Ctrl+C y el bloqueo dejan la máquina sin procesos ni instalaciones a medias.
Read: esos RF, INV-3; plan «Algorithms».
Preserve: la instalación anterior.
Verify: sus escenarios salvo RF-19.E1 y la parte de descarga de RF-19.F1 (B3).
Reviewers: sdd-reviewer, security-reviewer.
- [x] T5. Tests en rojo de B2. [test]
- [x] T6. Límites, señales, bloqueo e interrupción de la instalación. [infrastructure]

### B3 — Instalar y actualizar desde Git (RF-4, RF-5, RF-6, RF-9)
Tasks: T7–T9 · Depends on: B2.
Done when: instala por etiqueta desde un repositorio que pide credencial y actualiza sin bajar de versión.
Read: esos RF, INV-5; decisiones de Git del plan.
Preserve: hooks y `fsmonitor` desactivados.
Verify: sus escenarios salvo RF-9.E4 (B4), más RF-19.E1 y la descarga de RF-19.F1.
Reviewers: sdd-reviewer, security-reviewer.
- [x] T7. Tests en rojo de B3. [test]
- [x] T8. Origen Git y elección de etiqueta. (RF-4, RF-5, RF-6) [domain, infrastructure]
- [x] T9. `plugin update`. (RF-9) [application]

### B4 — Gestionar y descubrir (RF-3, RF-10, RF-11, RF-16, RF-17)
Tasks: T10–T12 · Depends on: B1, B2 (B3 para el orden).
Done when: enlazar, desactivar, eliminar, ayuda y `supports` cumplen sus escenarios sin ejecutar código de plugins.
Read: esos RF, INV-2, INV-4.
Preserve: respuestas de `supports` que usa rigorkit.
Verify: sus escenarios, RF-8.F2, RF-13.F2, RF-9.E4, `supports.test.ts`, `yarn test src`.
Reviewers: sdd-reviewer, architecture-reviewer.
- [x] T10. Tests en rojo de B4. [test]
- [x] T11. `link`, `enable`, `disable`, `remove`. (RF-3, RF-10, RF-11) [application]
- [x] T12. Ayuda, `supports` y sección de plugins en el README. (RF-16, RF-17) [infrastructure, docs]

## Cierre
Verificación del cambio completo contra la spec, revisión final de los tres perfiles y demostración manual con tu repositorio privado (tuya). `yarn lint` y `yarn build` los corres tú.
