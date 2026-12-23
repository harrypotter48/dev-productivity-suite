# Capability — run (tareas del proyecto con salida breve)
Estado actual de `devbooster run <tarea>` tras los cambios 010-run-test (`specs/archive/010-run-test/`) y 011-run-basic-tasks (`specs/archive/011-run-basic-tasks/`).

## Invariants
- INV-1: Solo se ejecuta el comando declarado en `run.<tarea>` de `.devbooster/config.yaml`; un script homónimo de `package.json` no se ejecuta solo.
- INV-2: DevBooster conserva el código de salida del comando. `ok` requiere exit 0.
- INV-3: El log de cada ejecución conserva completos stdout y stderr, sin importar el filtrado de terminal.

## Functional requirements (EARS)
- RF-1: CUANDO se ejecuta `devbooster run <tarea> [-- argumentos...]` con `test`, `build`, `lint` o `typecheck`, EL SISTEMA DEBERÁ leer la configuración del directorio actual y ejecutar el comando declarado sin shell, con los argumentos añadidos literalmente.
- RF-2: SI la tarea no existe, o su comando falta o la sección `run` es inválida, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 sin iniciar un proceso, indicando las tareas válidas o la clave requerida.
- RF-3: CUANDO el comando sale con 0, EL SISTEMA DEBERÁ imprimir una línea `ok <tarea> · <duración>s`; solo en `test` añade `· N passed` cuando el runner informa el conteo.
- RF-4: SI el comando sale con un código distinto de 0, ENTONCES EL SISTEMA DEBERÁ imprimir por stderr hasta 40 diagnósticos únicos sin ANSI, la ruta del log y `exit <código>`. Reconoce Jest, Vitest, Node.js, pytest, Go, Cargo, tsc, ESLint y Vite/Rollup; sin formato reconocido filtra líneas de error.
- RF-5: SI el comando no puede iniciarse, ENTONCES EL SISTEMA DEBERÁ indicar la causa y salir con 127 (no existe), 126 (sin permiso) o 1; una señal sale con 128 más su número.
- RF-6: CUANDO se ejecuta `devbooster supports run`, EL SISTEMA DEBERÁ imprimir `devbooster-supports-v1` y salir con 0, sin leer la configuración.

## Límites conocidos
- El log se crea en un directorio temporal privado por ejecución; DevBooster no lo borra.
- La ejecución concurrente y el fallback integrado de Rigorkit no están verificados.
