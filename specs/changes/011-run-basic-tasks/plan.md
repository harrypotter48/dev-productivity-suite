# Plan para las tareas básicas de run

> Departamento Design · Aprobado por el owner · Configuración Rigorkit `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`.
> Base inspeccionada `fe1dede7d58f777f824f5c196b1079315f7c62cf`. Revisión independiente pendiente.

```yaml
schema: 1
run:
  test: [yarn, test]
  build: [yarn, build]
  lint: [yarn, lint]
  typecheck: [yarn, tsc, --noEmit]
```

El YAML ilustra comandos que el proyecto puede declarar. Cada clave es opcional y una sección `run` presente debe tener al menos una entrada válida. Se rechazan las claves fuera del conjunto aprobado. Los argumentos después de `--` se añaden literalmente al vector. Se conserva la lectura desde el directorio actual, la ejecución directa sin shell y el exit 2 con la clave requerida cuando falta su comando.

| Requisito | Cambios y consumidores |
|---|---|
| RF-1 | Compartir el tipo de tarea entre CLI, cargador, aplicación y puerto. En `check.schema.json`, reutilizar una definición del vector de ejecución para las cuatro claves. `load-run-config.ts` valida la sección local y selecciona la invocación por clave. `ConfigResolver.ts` y `CheckConfigLoader.ts` consumen la misma validación al leer las configuraciones de `check`, `config` y `test-rules`. |
| RF-2 | Generalizar `run-test.ts` a una consulta de ejecución por tarea. En éxito usar su nombre y duración. Leer el conteo del log solo para `test`. Mantener stdout para éxito y stderr para fallo en `commands/run/run.ts`. |
| RF-3 | Pasar la tarea al puerto de ejecución y nombrar el archivo `<tarea>.log` dentro del directorio temporal privado y único. Reutilizar la captura de ambos streams, los extractores, el filtro genérico y el manejo de fallos existentes. |
| RF-4 | Mantener el handshake en `src/main.ts` y `supports.ts`. Probar la configuración de solo `test` con la suite congelada de 010. |

## Verificación

- Añadir una suite separada para 011 con fixtures de procesos locales. Cubrir selección, argumentos, stdout, log completo, estados de salida, resumen y errores de configuración. La prueba previa de `build` sin declarar sigue comprobando que un script homónimo en `package.json` no se ejecuta.
- Comprobar el esquema por sus consumidores con una configuración que combine reglas y una tarea básica. Incluir el handshake existente y las pruebas de regresión acotadas de `run`, configuración y CLI.
- Ejecutar las comprobaciones de escenarios, trazabilidad, congelación y diff. Después, revisión independiente y aceptación del owner. El build y lint reales del repo quedan a cargo del owner.
