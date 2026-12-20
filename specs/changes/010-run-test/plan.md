# Plan técnico — `devbooster run test`

> Departamento: Design · Estado: propuesto · Configuración del proyecto: blob `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`.

## Configuración y contrato propuestos

```yaml
schema: 1
run:
  test: [yarn, test]
```

- `run.test` es un vector de argumentos. DevBooster recibe el ejecutable y sus argumentos por separado y usa `spawn` sin shell. Lee `.devbooster/config.yaml` desde el directorio actual y ejecuta allí. La declaración es local al archivo. Los presets y `extends` siguen aplicando a las reglas de `check`.
- `devbooster run test -- <argumentos>` pasa cada argumento adicional al comando, manteniendo el alcance de pruebas que solicita Rigorkit. Ejemplo: `devbooster run test -- src/infrastructure/cli`.
- `run` puede coexistir en un archivo con reglas de `check` o en un archivo dedicado a `run`. Los lectores de `check` permiten la clave `run` y siguen exigiendo reglas cuando se ejecuta `check`.
- Salida de éxito en stdout: `ok test · 128 passed · 4.2s` o `ok test · 4.2s` si la salida del runner carece de un conteo fiable. Go `test` sin salida detallada es un ejemplo. Fallo en stderr: hasta 40 diagnósticos únicos y un pie `exit <código> · log: <ruta absoluta>`. El pie lleva el código aun si el filtro carece de coincidencias.
- Cada ejecución crea `test.log` en un directorio temporal privado y único. Ambos streams del proceso hijo apuntan al mismo descriptor. El ejecutor cierra el descriptor al terminar y conserva el archivo en el directorio temporal del sistema. El éxito mantiene una sola línea con el formato acordado.
- El estado numérico del hijo se conserva. Errores de uso o configuración salen con 2, ejecutable ausente con 127, fallo al iniciar el ejecutable por permisos con 126, terminación por señal con `128 + señal`, y errores de escritura o lectura del log sin estado de proceso que conservar con 1. Si la lectura del log falla después de un exit distinto de 0, se conserva ese exit y se indica la causa.

## Cambios y consumidores

| Capa | Cambio | Trazabilidad |
|---|---|---|
| CLI | Registrar `run` en `DevBoosterCLI.ts:20` con Commander y reutilizar `supports.ts:5` para el handshake que imprime `src/main.ts:11`. | RF-1 a RF-4 |
| Configuración | Usar `yaml` y AJV para `run.test`. Compartir su definición de esquema con la validación del archivo directo (`CheckConfigLoader.ts:484`, `check.schema.json:6`) y aceptar la sección en el resolver (`ConfigResolver.ts:186`), que usan `check`, `config` y `test-rules` por `src/main.ts:115`. `run` valida la sección local, sin resolver reglas ni Git. | RF-1, INV-1 |
| Aplicación y dominio | Definir el contrato del ejecutor en `src/domain/ports` y coordinar ejecución, tiempo y resultado en aplicación. Hacer puro el análisis de diagnósticos y conteos. | RF-1 a RF-3, INV-2 |
| Infraestructura | Ejecutar el proceso y capturar a disco. Reutilizar el patrón de eventos `error` y `close` de `ProcessSynthRunner.ts:25` y mantener la captura a disco propia de `run`. Procesar el log línea a línea. | RF-1 a RF-3, INV-3 |

## Extracción y verificación

- Limpiar secuencias ANSI antes de clasificar y deduplicar. Reconocer cabeceras de suite y asserts de Jest/Vitest, fallos de pytest, fallos de paquete y de test en Go, errores de Cargo, ubicaciones y códigos de tsc y diagnósticos de ESLint. Recurrir al filtro genérico de líneas de error cuando no se reconozca un diagnóstico específico. Validar con ejemplos de salida y mantener el límite combinado.
- Verificar conteos con resúmenes reales representados por fixtures. Los conteos de suites y archivos tienen escenarios de regresión para evitar que se impriman como pruebas aprobadas. Para `test` con plan de argumentos, probar que rutas con espacios y metacaracteres llegan literalmente al ejecutable.
- Las pruebas de integración usan fixtures locales y procesos Node controlados para verificar exit, captura completa, concurrencia del log y compatibilidad del archivo compartido. Verificar descubrimiento y handshake en el punto de entrada. Incluir una comprobación de `check`, `config` y `test-rules` con la sección `run` presente.
- Usar Jest ESM, imports `.js`, AJV y YAML instalados. Las pruebas unitarias y de integración se ejecutan por ruta. Build, lint, typecheck y otros checks sujetos a autorización quedan pendientes.
