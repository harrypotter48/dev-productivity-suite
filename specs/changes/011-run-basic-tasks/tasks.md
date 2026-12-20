# Tareas para las tareas básicas de run

> Departamento Build · Plan y tareas aprobados. Configuración Rigorkit `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`. Pendiente de aprobación del commit rojo.

## Evidencia roja

- Base comprobada: `fe1dede7d58f777f824f5c196b1079315f7c62cf`.
- Prueba nueva: `src/infrastructure/cli/commands/run/run-basic.test.ts`, blob `16404cc8545f01b7ed1722c635a0036a68cdc965`. La prueba de 010 sigue intacta.
- `env NODE_NO_WARNINGS=1 yarn test src/infrastructure/cli/commands/run/run-basic.test.ts --runInBand --no-watchman` mediante `test-summary`: exit 1, 13 pruebas rojas y 1 verde. La CLI actual rechaza las tareas básicas, y el esquema compartido requiere `test` y rechaza `build`. El caso del handshake y `test` pasa.
- `check-scenarios.mjs` estricto para esta spec valida 17 escenarios. `git diff --check` pasa.

## Trabajo

- [ ] Añadir pruebas de integración separadas para RF-1 a RF-4 y registrar resultado rojo, base, rutas y hash tras aprobación explícita del commit.
- [ ] Generalizar esquema y cargador. Conectar la tarea elegida al ejecutor, al resumen y al nombre del log.
- [ ] Documentar en README la configuración explícita de las cuatro tareas y los formatos de salida.
- [ ] Registrar pruebas acotadas y comprobaciones de escenarios, trazabilidad y congelación antes de la revisión independiente.
- [ ] Registrar la revisión y pedir aceptación del owner.

Se entrega cuando las tres tareas pasan por la CLI con el contrato aprobado y `test` conserva su comportamiento.
