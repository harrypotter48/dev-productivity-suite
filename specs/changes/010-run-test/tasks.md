# Tareas — `devbooster run test`

## Estado

- Departamento: Build. Especificación, plan y tareas aprobados por el owner. Pruebas rojas ejecutadas. Commit rojo pendiente de autorización explícita.
- Bloque autorizado: preparación de pruebas. Implementación después del commit rojo aprobado.
- Referencias: `spec.md`, `plan.md`, `specs/constitution.md` y `specs/baselines/cli.md`.
- Base confirmada para la corrida roja: `d0d05d5ec85fc3b34eb5555cd4aab4ebabe91a06`.
- Pruebas rojas: `src/infrastructure/cli/commands/run/run.test.ts`, blob `220c3c450f6b01a367b1495f313473f8e6ecb13a`. Congelación pendiente del hash del commit aprobado.
- Evidencia: `yarn test src/infrastructure/cli/commands/run/run.test.ts --runInBand --no-watchman` dio exit 1 y 22 fallos de aserción. La CLI carece del comando y del handshake, y el lector directo rechaza la clave `run`. `--no-watchman` evitó el error de permisos al iniciar Watchman en el sandbox.

## Bloque de entrega

Hecho cuando `run test` ejecuta la declaración local, devuelve la salida y el código esperados, deja el log completo y se detecta por `supports run`.

- [ ] Preparar y ejecutar pruebas rojas acotadas para RF-1 a RF-4. Cubrir configuración compartida, argumentos literales, conteo, seis familias de diagnósticos más fallback, límites, código de salida y logs separados. Registrar comando, estado, resultados y rutas para aprobación explícita del commit rojo.
- [ ] Construir la carga y validación de configuración, el ejecutor con log y los extractores, y conectarlos a Commander y `supports`. Mantener congeladas las pruebas aprobadas.
- [ ] Ejecutar checks mecánicos aplicables y pruebas acotadas. Revisar los consumidores de configuración, la instalación del esquema y el flujo integrado. Registrar resultados y checks pendientes antes de la revisión independiente combinada.
- [ ] Presentar evidencia y veredicto al owner para aceptación. Solicitar aprobación explícita para cada commit.
