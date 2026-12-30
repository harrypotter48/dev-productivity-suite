# Casos de rigorkit → DevBooster

Para revisar antes de quitar los tests de rigorkit (bloque 3). Los nuevos están en `src/__tests__/015-verify-checkers.test.ts`.

| Archivo de rigorkit | Caso | Caso nuevo |
|---|---|---|
| `check-frozen-tests` | RF-8.H1 límite limpio | RF-1.H1; RF-1.E1 (carpetas anidadas) |
| | RF-8.F1 falta el `test(red)` | RF-3.F2 |
| | RF-8.E1 sin rutas de tests; RF-8.E2 ruta en blanco | RF-8.F2 |
| | RF-8.F2 cambio revertido | RF-1.E1 |
| | RF-8.H2 enmienda con cita | RF-1.H2 |
| | RF-8.F3 `test(amend)` sin cita | RF-1.F2 |
| | RF-8.F4 índice; RF-8.F5 sin seguimiento | RF-4.F1, RF-4.E1 |
| | RF-8.F5 renombrado ya confirmado | RF-1.E1 |
| | RF-8.S1 valor como opción | RF-2.S1 |
| | RF-8.S2 constitución cambiada; RF-8.S3 enlace | RF-1.S1, RF-8.S1 |
| `check-branch-trace` | RF-9.H1, E1 citas | RF-5.H1 |
| | RF-9.F1 sin cita; F2 cita borrada; F3 otro bloque | RF-5.E3, RF-5.H1 |
| | RF-9.E2 textos y `?.`; E5 texto de plantilla | RF-5.E1 |
| | RF-9.E5 expresión citada dentro de `${}` | RF-5.H1 |
| | RF-9.E3 sin seguimiento; F4 índice | RF-5.E3, RF-5.F1 |
| | RF-9.F5 expresiones en plantillas | RF-5.H1 |
| `factory-cli` | RF-8.H3 scripts copiados sin el clon | No aplica: ya no se copian |
| | RF-9.E4 argumentos y archivo de diff | RF-8.E1, RF-9.E1 |
| `check-scenarios` | encabezados en inglés y español | RF-6.H1, RF-6.E1 |
| | sin sección | RF-6.F2 |
| | manual; escenario sin test | RF-7.H1, RF-7.F1 |
| | RF-25.H1 (la spec 001 de rigorkit) | Se quita (`AMEND-015-1`): dependía de los tests que se borran |
| `038-harness-holes` (parte de tests congelados) | segundo `test(red)` que reemplaza, añade o borra | RF-3.H1, RF-3.F1, RF-2.E1 |
| | enmienda inventada, ID más largo, palabra suelta | RF-1.F1 |
| | anclas, constitución de un paquete | RF-1.H2 |
| | añadir a un archivo sin salto de línea final | RF-3.H1 |
