# Ejecutar build, lint y typecheck

> Origen HU-11 · Departamento Understand · Alcance aprobado por el owner.
> Configuración Rigorkit con schema 1 y lane software, blob `631c3a0709b5e8fb26ca19507f16fafcf861e9ad`. Sin brechas de contexto para definir el contrato.

## Requisitos

- RF-1: `devbooster run <tarea> -- <argumentos>` admite `build`, `lint` y `typecheck`. Cada tarea usa su propia entrada explícita en `.devbooster/config.yaml`, con el mismo formato de argumentos que `run.test`. Puede configurarse cada tarea por separado.
- RF-2: Si el comando sale con cero, imprime una sola línea `ok <tarea> · <duración>s`. Conserva el conteo exclusivamente para `test`.
- RF-3: Cada ejecución conserva stdout y stderr completos en un archivo de log. En caso de fallo aplica el resumen de diagnósticos existente, incluidos TypeScript, ESLint y el filtro genérico. Imprime hasta 40 diagnósticos únicos sin ANSI, la ruta del log y el código real, que también devuelve al invocador.
- RF-4: `supports run` conserva su respuesta actual. Las configuraciones existentes que declaran solo `test` siguen siendo válidas.

## Escenarios de prueba

| ID | Entrada y acción | Resultado |
|---|---|---|
| RF-1.H1 | Configurar e invocar cada tarea con argumentos adicionales | Se ejecuta el comando correspondiente con los argumentos literales |
| RF-1.E1 | Configurar solo una de las tareas e invocarla | La tarea configurada se ejecuta |
| RF-1.F1 | Invocar una tarea básica sin declararla, con script homónimo en `package.json` | Sale con 2 y muestra la clave de configuración requerida sin iniciar un proceso |
| RF-1.F2 | Invocar una tarea fuera del conjunto admitido | Sale con 2 e informa las tareas válidas |
| RF-1.S1 | Pasar un argumento con caracteres de shell | El argumento llega literalmente al proceso |
| RF-2.H1 | La tarea sale con 0 e imprime varias líneas, incluido texto similar a un conteo | Stdout contiene solo `ok <tarea> · <duración>s` y el log conserva la salida |
| RF-2.E | n/a — el caso de conteo aparente se cubre en H1 | |
| RF-2.F | n/a — el código distinto de cero se cubre en RF-3.F1 | |
| RF-2.S | n/a — el éxito contiene el nombre admitido y la duración | |
| RF-3.H | n/a — el log en éxito se cubre en RF-2.H1 | |
| RF-3.F1 | La tarea sale con 7 y reporta un error TypeScript, ESLint o genérico | Sale con 7, reporta el diagnóstico, la ruta del log completo y `exit 7` |
| RF-3.E1 | La tarea emite más de 40 diagnósticos distintos, repeticiones y ANSI | Resumen limitado y limpio, log completo |
| RF-3.S | n/a — la limpieza ANSI se cubre en E1 | |
| RF-4.H1 | Consultar `supports run` y ejecutar `run test` con una configuración de la entrega anterior | Se conserva la detección y el comportamiento existente |
| RF-4.E1 | Combinar una regla de check con una tarea básica | Los dos lectores de reglas reciben la regla |
| RF-4.F | n/a — el handshake disponible se comprueba en H1 | |
| RF-4.S | n/a — el handshake no requiere leer configuración | |

Otras tareas e integración de Rigorkit corresponden a entregas posteriores.
