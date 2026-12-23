# Tareas — `devbooster run test`

## Estado

- Departamento: Verify. Especificación, plan y tareas aprobados por el owner. Implementación local y comprobaciones mecánicas completas para el alcance ejecutado.
- Revisión independiente cerrada sin bloqueos tras una ronda de corrección. El owner aceptó la entrega y autorizó el commit verde.
- Referencias: `spec.md`, `plan.md`, `specs/constitution.md` y `specs/baselines/cli.md`.
- Base confirmada para la corrida roja: `d0d05d5ec85fc3b34eb5555cd4aab4ebabe91a06`.
- Rojo aprobado: `88d52e4d94b30f60134fe34d9c5f5120d502597d`. Prueba congelada: `src/infrastructure/cli/commands/run/run.test.ts`, blob `220c3c450f6b01a367b1495f313473f8e6ecb13a`.
- Evidencia: `yarn test src/infrastructure/cli/commands/run/run.test.ts --runInBand --no-watchman` dio exit 1 y 22 fallos de aserción. La CLI carece del comando y del handshake, y el lector directo rechaza la clave `run`. `--no-watchman` evitó el error de permisos al iniciar Watchman en el sandbox.

## Bloque de entrega

Hecho cuando `run test` ejecuta la declaración local, devuelve la salida y el código esperados, deja el log completo y se detecta por `supports run`.

- [x] Preparar y ejecutar pruebas rojas acotadas para RF-1 a RF-4. El owner autorizó el commit de las pruebas observadas.
- [x] Construir la carga y validación de configuración, el ejecutor con log y los extractores, y conectarlos a Commander y `supports`. El chequeo de congelación confirma que las pruebas aprobadas se preservaron.
- [x] Ejecutar checks mecánicos aplicables y pruebas acotadas. Registrar resultados y checks pendientes antes de la revisión independiente combinada.
- [x] Presentar evidencia y veredicto al owner. Aceptación de la entrega y autorización explícita del commit verde registradas.

## Evidencia de verificación

- `env NODE_NO_WARNINGS=1 yarn test src/infrastructure/cli src/infrastructure/config src/application/queries --runInBand --no-watchman` dio exit 0, con 421 pruebas aprobadas en 31 suites. Incluye las 22 pruebas congeladas.
- `env NODE_NO_WARNINGS=1 yarn test src/__tests__/check-debt-cli.test.ts --runInBand --no-watchman` dio exit 0, con seis pruebas aprobadas de compatibilidad de la CLI. `NODE_NO_WARNINGS=1` silencia la advertencia experimental de Jest que contaminaba la captura del stream en las pruebas.
- `check-scenarios --strict`, `check-branch-trace`, `check-frozen-tests` y `git diff --check` dieron exit 0. El chequeo de escenarios encontró 16 filas y una comprobación manual. La versión instalada devolvió exit 1 sin salida para `supports run`. El fallback sigue siendo responsabilidad de Rigorkit.
- Cobertura compartida: las pruebas recorren el cargador directo y el resolver con `run` y reglas en el mismo documento. Los comandos existentes `check`, `config` y `test-rules` tienen pruebas propias. El fixture compartido verifica la creación de logs distintos en ejecuciones sucesivas.
- Pendientes: compilación e instalación del binario nuevo, lint y typecheck. Estos comandos requieren autorización explícita. La verificación de logs cubre ejecuciones sucesivas. La concurrencia y el fallback integrado de Rigorkit quedan sin verificar.

## Revisión independiente y corrección

- RF-2: el extractor ahora reconoce conteos de `pytest -q` sin separadores `=`. RF-3: los errores de inicio `go:` y los avisos de ESLint sobre configuración faltante se consideran diagnósticos.
- Después de la corrección, `env NODE_NO_WARNINGS=1 yarn test src/infrastructure/cli src/infrastructure/config src/application/queries src/__tests__/check-debt-cli.test.ts --runInBand --no-watchman` dio exit 0, con 427 pruebas aprobadas en 32 suites. Escenarios estrictos, trazabilidad, congelación y `git diff --check` dieron exit 0. Los formatos adicionales se comprobaron por inspección de los extractores, sin alterar las pruebas congeladas.
- El revisor revalidó ambas correcciones. El commit verde contiene la implementación y la evidencia de verificación.

## Seguimiento de node:test

- Departamento Verify. Base `e3c2074`, configuración Rigorkit `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`. El owner autorizó corregir RF-3.H1 para incluir el nombre de cada fallo del reporter `spec` de Node.js.
- La regresión nueva en `src/application/queries/run-task.test.ts` falló antes del ajuste y pasó después. `env NODE_NO_WARNINGS=1 yarn test src/application/queries/run-task.test.ts src/infrastructure/cli/commands/run --runInBand --no-watchman` mediante `test-summary`: exit 0, 37 pruebas en 3 suites.
- Node.js 24 con un fallo real de aserción confirmó nombre único, aserción, exit 1 y referencia al log. Trazabilidad y diff pasan. Las suites congeladas previas siguen intactas. El owner autorizó registrar la corrección y la regresión juntas.

## Seguimiento AMEND-CHECK-NO-RULES

- Departamento Verify. Enmienda y plan aprobados. Base comprobada `de656ab15e8c60df907548323cbf5d8280889a1d`, configuración Rigorkit `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`. Commit de enmienda aprobado `23b915b8fffbc72f5f232ae688bfe8c4e50f938d`.
- Las expectativas del cargador y del resolver aceptan explícitamente `rules: []`. La suite `src/infrastructure/cli/commands/check/check.no-rules.test.ts` cubre ambos formatos, herencia, alcance por paquete y errores de configuración.
- `env NODE_NO_WARNINGS=1 yarn test src/infrastructure/cli/commands/check/check.no-rules.test.ts src/infrastructure/config/CheckConfigLoader.test.ts src/infrastructure/config/ConfigResolver.test.ts --runInBand --no-watchman` mediante `test-summary`: exit 1, 8 pruebas rojas y 43 verdes. La implementación actual exige reglas locales.
- `env NODE_NO_WARNINGS=1 yarn test src/infrastructure/config src/infrastructure/cli src/application/queries src/__tests__/check-debt-cli.test.ts --runInBand --no-watchman` mediante `test-summary`: exit 0, 448 pruebas en 35 suites. Trazabilidad desde `de656ab` y `git diff --check` pasan. Los tres archivos de pruebas son idénticos a los de `23b915b`.
- `check-frozen-tests --base fe1dede --red bdc988e` reconoce los tres archivos enmendados y falla con un hallazgo histórico: `de656ab` añadió `src/application/queries/run-task.test.ts` sin un commit `test(amend)` que cite la enmienda. El owner pidió registrar los cambios pendientes para limpiar el worktree. La revisión independiente sigue pendiente.

## Archivo

- Archivado el 2026-12-22 por orden del owner.
- Pendiente al archivar: revisión independiente de AMEND-CHECK-NO-RULES; hallazgo de `check-frozen-tests` por `de656ab` sin `test(amend)`; lint, typecheck, build e instalación del binario sin evidencia registrada aquí.
