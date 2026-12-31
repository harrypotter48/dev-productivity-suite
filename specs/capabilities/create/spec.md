# Capability — create (crear proyectos)
Estado tras los cambios 013-plantillas-minimas y 014-convenciones-frontend (archivos en `specs/archive/`). Publicado en la 2.0.0. Cada cambio conserva su numeración de RF.

## Functional requirements (EARS)
### Disposición generada
- RF-1: CUANDO se crea un proyecto `next` o `react`, EL SISTEMA DEBERÁ poner la interfaz bajo `src/presentation/`, con cada página en `pages/<X>Page/index.tsx` y cada componente en `<Nombre>/index.tsx` dentro de una carpeta `components/`.
- RF-2: CUANDO se crea un proyecto `next` o `react` con checks, EL SISTEMA DEBERÁ generar un proyecto que pasa `check` sin hallazgos de ninguna severidad.

### Versión fijada
- RF-10: CUANDO se crea un proyecto que no queda dentro de un repositorio existente, EL SISTEMA DEBERÁ fijar en su configuración la versión exacta de DevBooster que lo creó.
- RF-16: SI un proyecto con checks se crea dentro de un repositorio existente, ENTONCES EL SISTEMA DEBERÁ no escribir la versión en su configuración y decir la línea que hay que añadir en la configuración de la raíz.

# Plantillas mínimas (cambio 013-plantillas-minimas)

## Invariants
- INV-1: Nunca se escribe en un destino que no sea un directorio inexistente o vacío.
- INV-2: Ninguna opción aceptada queda sin efecto.
- INV-3: Crear un proyecto no instala dependencias ni ejecuta código del proyecto creado.
- INV-4: Las reglas de `check` y el comportamiento de `check`, `run`, `brain`, `code` y `git` no cambian; de los presets solo cambian los de plantilla (RF-19).

## Functional requirements (EARS)
### Plantillas (H1)
- RF-1: THE SYSTEM SHALL ofrecer exactamente las plantillas `next`, `react` y `nest`.
- RF-2: IF se pide `react-next`, `react-vite` o `basic-web`, THEN THE SYSTEM SHALL fallar sin escribir y nombrar la plantilla que la reemplaza (`next`, `react` y `next`).
- RF-3: WHEN se crea un proyecto, THE SYSTEM SHALL generar un proyecto TypeScript estricto en el que la instalación con Yarn y las tareas declaradas (`build` y las activadas entre `lint`, `typecheck`, `test` y comprobación de formato) terminan con éxito sin editar archivos.
- RF-4: THE SYSTEM SHALL incluir en todo proyecto `.gitignore`, un archivo de ejemplo de variables de entorno, la versión de Node requerida y una versión fija de Yarn 4 que instala en `node_modules`.
- RF-5: THE SYSTEM SHALL declarar en la configuración de DevBooster del proyecto las tareas activadas entre `test`, `build`, `lint` y `typecheck`, de modo que `devbooster run` las ejecute.
- RF-6: WHEN se crea un proyecto `nest`, THE SYSTEM SHALL incluir un endpoint de salud que responde que el servicio está disponible.
- RF-7: IF un proyecto `nest` arranca con `PORT` o `NODE_ENV` inválida, THEN el proyecto SHALL detenerse y nombrar la variable sin mostrar su valor; ambas son opcionales y tienen valor por defecto.

### Opciones (H2, H3)
- RF-8: THE SYSTEM SHALL activar ESLint, Prettier, Jest y typecheck cuando no se indique lo contrario.
- RF-9: WHERE una de esas cuatro opciones está desactivada, THE SYSTEM SHALL omitir sus archivos, dependencias, scripts y tareas; con typecheck desactivado solo se omiten su script y su tarea, porque el proyecto sigue siendo TypeScript y `build` puede comprobar tipos.
- RF-10: THE SYSTEM SHALL ofrecer, además de esas cuatro, solo las opciones de agregar los checks de DevBooster (RF-24) e iniciar Git con un primer commit, cuyo mensaje se puede indicar.
- RF-11: IF la configuración pide una opción retirada o desconocida (CI, deploy, Cypress, Vitest, Stylelint) activada, THEN THE SYSTEM SHALL fallar sin escribir y nombrar cada opción rechazada.

### Nombre y destino (H1)
- RF-12: WHEN se indica un destino como argumento, THE SYSTEM SHALL usar el nombre de su carpeta como nombre del proyecto, sin volver a preguntarlo.
- RF-13: WHEN el archivo de configuración declara un nombre distinto del nombre del destino, THE SYSTEM SHALL avisarlo y usar el del destino.
- RF-14: IF el nombre del proyecto no es válido como nombre de paquete (minúsculas, números, `-` y `_`, empezando por letra o número, hasta 214 caracteres), THEN THE SYSTEM SHALL fallar sin escribir.

### Fallos (H4)
- RF-15: IF el destino existe y no es un directorio vacío, THEN THE SYSTEM SHALL fallar sin modificarlo.
- RF-16: IF falla la escritura de cualquier archivo, THEN THE SYSTEM SHALL borrar solo lo que creó y terminar con error.
- RF-20: IF la creación se interrumpe con Ctrl+C o una señal de terminación, THEN THE SYSTEM SHALL borrar solo lo que creó y terminar con error.
- RF-17: IF falla el inicio de Git o el primer commit, THEN THE SYSTEM SHALL conservar el proyecto, terminar con éxito y avisar la causa y los comandos para completarlo.
- RF-21: WHEN el destino está dentro de un repositorio Git existente, THE SYSTEM SHALL crear el proyecto sin iniciar Git ni hacer commit, y avisarlo.
- RF-22: THE SYSTEM SHALL limitar sus operaciones de Git al repositorio del destino, aunque el entorno señale otro repositorio.
- RF-18: WHEN la creación termina, THE SYSTEM SHALL mostrar la versión de Node requerida y los comandos para activar Corepack, instalar con Yarn y arrancar ese proyecto.
- RF-23: THE SYSTEM SHALL entrecomillar cada ruta y mensaje de los comandos que muestra de modo que, al pegarlos, no se ejecute nada de su contenido.

### Presets (H1)
- RF-19: THE SYSTEM SHALL ofrecer los presets `devbooster:next`, `devbooster:react` y `devbooster:nest` en lugar de `devbooster:react-next` y `devbooster:react-vite`, y un proyecto recién creado SHALL pasar `check` con el preset de su plantilla.
- RF-24: WHEN se crea un proyecto respondiendo preguntas, THE SYSTEM SHALL preguntar si se agregan los checks de DevBooster, con sí como respuesta propuesta; un archivo de configuración que no lo indique los agrega.
- RF-25: WHERE los checks están agregados, THE SYSTEM SHALL configurar en el proyecto el preset de su plantilla, y todo el código generado SHALL pasar `check` sin hallazgos de ninguna severidad y sin reglas apagadas, rebajadas ni archivos ignorados para lograrlo.
- RF-26: THE SYSTEM SHALL incluir en cada preset de plantilla reglas de estructura de carpetas, nombres de archivo, límites entre capas, código prohibido o exigido, variables de entorno declaradas y ausencia de secretos en el archivo de ejemplo de variables.
- RF-27: IF se agregan los checks y los archivos generados quedan fuera de Git, THEN THE SYSTEM SHALL avisar que `check` necesita que estén en Git y mostrar los comandos.
