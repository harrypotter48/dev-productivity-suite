# Tareas para las tareas básicas de run

> Departamento Verify · Entrega aceptada por el owner. Configuración Rigorkit `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`.

## Evidencia roja

- Base comprobada: `fe1dede7d58f777f824f5c196b1079315f7c62cf`.
- Rojo aprobado: `bdc988e332d86c46edd2d262fb315d24dbe4fe9f`.
- Prueba nueva: `src/infrastructure/cli/commands/run/run-basic.test.ts`, blob `16404cc8545f01b7ed1722c635a0036a68cdc965`. La prueba de 010 sigue intacta.
- `env NODE_NO_WARNINGS=1 yarn test src/infrastructure/cli/commands/run/run-basic.test.ts --runInBand --no-watchman` mediante `test-summary`: exit 1, 13 pruebas rojas y 1 verde. La CLI actual rechaza las tareas básicas, y el esquema compartido requiere `test` y rechaza `build`. El caso del handshake y `test` pasa.
- `check-scenarios.mjs` estricto para esta spec valida 17 escenarios. `git diff --check` pasa.

## Trabajo

- [x] Añadir pruebas de integración separadas para RF-1 a RF-4 y registrar resultado rojo, base, rutas y hash tras aprobación explícita del commit.
- [x] Generalizar esquema y cargador. Conectar la tarea elegida al ejecutor, al resumen y al nombre del log.
- [x] Documentar en README la configuración explícita de las cuatro tareas y los formatos de salida.
- [x] Registrar pruebas acotadas y comprobaciones de escenarios, trazabilidad y congelación antes de la revisión independiente.
- [x] Registrar la revisión y pedir aceptación del owner.

Se entrega cuando las tres tareas pasan por la CLI con el contrato aprobado y `test` conserva su comportamiento.

## Evidencia de implementación

- `env NODE_NO_WARNINGS=1 yarn test src/infrastructure/cli src/infrastructure/config src/application/queries src/__tests__/check-debt-cli.test.ts --runInBand --no-watchman` mediante `test-summary`: exit 0, 441 pruebas en 33 suites, incluidas las 14 de 011 y las 22 congeladas de 010.
- Escenarios estrictos (17), trazabilidad desde `fe1dede`, congelación en `bdc988e` y `git diff --check`: exit 0.
- Revisión independiente: un hallazgo medio en RF-3. En errores de resolución de Vite, el resumen mostraba el aviso de fallo y omitía la causa. Se añadieron las líneas `Could not resolve` y `Could not load` al extractor y el revisor cerró el hallazgo sin otros bloqueos.
- Tras la corrección se repitieron las 441 pruebas y las comprobaciones mecánicas con exit 0. Una comprobación directa con el log de Vite verificó el diagnóstico de resolución, el exit 7 y la ruta. Pruebas congeladas intactas.
- El owner aceptó la entrega y autorizó el commit de implementación. Prueba manual con la CLI compilada y las tareas reales del proyecto a cargo del owner.

## Archivo

- Archivado el 2026-12-22 por orden del owner.
- Pendiente al archivar: prueba manual con el CLI compilado y las tareas reales del proyecto (owner).
