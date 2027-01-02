# Capability — plugins (instalar, encontrar y lanzar)
Estado actual de los plugins externos tras el cambio 016-plugins-externos (`specs/archive/016-plugins-externos/`).

## Invariants
- INV-1: Nunca se ejecuta ni se carga código de un plugin que el usuario no haya instalado a mano; nada de la carpeta actual ni de su repositorio instala, activa o sustituye un plugin.
- INV-2: Los comandos, salidas, códigos y respuestas de `supports` del núcleo no cambian, y un plugin no puede reemplazarlos.
- INV-3: Una instalación o actualización que falla o se interrumpe deja lo que había.
- INV-4: Listar, mostrar la ayuda y responder `supports` no ejecutan código de plugins.
- INV-5: DevBooster no guarda credenciales ni secretos.

## Functional requirements (EARS)
### Instalar (H1)
- RF-1: IF el manifiesto falta, no cumple el formato publicado o pide una versión de protocolo que DevBooster no tiene, THEN THE SYSTEM SHALL rechazar el plugin y decir qué está mal; el nombre solo admite minúsculas, números y guiones, y empieza por letra.
- RF-2: WHEN el usuario instala con `devbooster plugin install` desde una carpeta, THE SYSTEM SHALL construir el plugin dentro de su repositorio, con lo que este declare, y guardar un resultado que funcione sin la carpeta de origen. La construcción puede usar todo el repositorio que contiene la carpeta, o solo la carpeta si no hay repositorio; un plugin que no declara construcción se copia tal cual.
- RF-3: WHERE el usuario pide enlazar la carpeta, THE SYSTEM SHALL ejecutar el plugin desde ella, construirlo al instalar y usar después lo que su autor reconstruya, sin reinstalar. IF el manifiesto enlazado deja de ser válido o cambia de nombre, THEN THE SYSTEM SHALL no ejecutar el plugin y decir por qué.
- RF-4: WHEN el usuario instala desde Git, THE SYSTEM SHALL tomar el plugin de la subcarpeta y la referencia indicadas y registrar el commit instalado.
- RF-5: IF no se indica referencia, THEN THE SYSTEM SHALL leer el nombre en el manifiesto de la rama principal y tomar la versión más alta entre las etiquetas `<nombre>-vX.Y.Z`.
- RF-6: IF el repositorio pide credenciales, THEN THE SYSTEM SHALL usar solo las que Git ya tenga configuradas, sin quedarse esperando una respuesta.
- RF-7: IF el nombre del plugin es el de un comando del núcleo, uno reservado o uno ya instalado desde otro origen, THEN THE SYSTEM SHALL rechazar la instalación. Son del núcleo todos sus comandos, también los ocultos, y todo nombre que `supports` responde; `plugin`, `help` y los que empiezan por `verify-` quedan reservados. Si una versión posterior del núcleo añade un comando con el nombre de un plugin instalado, corre el del núcleo y la lista lo señala.

### Gestionar (H2)
- RF-8: WHEN el usuario lista los plugins, THE SYSTEM SHALL mostrar de cada uno nombre, versión, origen, commit y si está activo.
- RF-9: WHEN el usuario actualiza un plugin instalado desde Git, THE SYSTEM SHALL instalar desde su mismo origen la versión etiquetada más alta, solo si es mayor que la instalada, decir de cuál a cuál pasó y conservar si estaba activo o desactivado; uno instalado desde carpeta o enlazado no se actualiza y se dice que se reinstale.
- RF-10: WHILE un plugin está desactivado, THE SYSTEM SHALL no ejecutarlo y decir cómo activarlo.
- RF-11: WHEN el usuario elimina un plugin, THE SYSTEM SHALL borrar su código y su registro y conservar su configuración y su estado, diciendo dónde están.

### Encontrar y lanzar (H3)
- RF-12: WHEN el usuario escribe `devbooster <plugin> <comando>` de un plugin activo, THE SYSTEM SHALL ejecutarlo en un proceso aparte, sin entregarle la terminal ni lo que llegue por un pipe, y entregarle comando, argumentos sin cambios, carpeta actual las carpetas de configuración y estado propias del plugin y el entorno del usuario, con la versión de DevBooster invocada aunque el proyecto fije otra. Sin comando, o con `--help` en su lugar, THE SYSTEM SHALL mostrar los comandos del plugin.
- RF-13: WHEN el plugin responde según el protocolo, con la versión del protocolo, un texto y un código de salida y ninguna clave más, THE SYSTEM SHALL mostrar el texto y terminar con ese código. IF un plugin instalado pide un protocolo que DevBooster ya no admite, THEN THE SYSTEM SHALL no ejecutarlo y pedir que se actualice.
- RF-14: IF el plugin no arranca, muere o responde algo que no cumple el protocolo, THEN THE SYSTEM SHALL terminar con error y nombrar el plugin y la causa.
- RF-15: IF un comando supera 5 minutos, o el tiempo mayor que su manifiesto pida para él, o 10 MB de salida sumando sus dos canales, THEN THE SYSTEM SHALL detenerlo junto con los procesos que lanzó y terminar con error. WHEN el usuario interrumpe un comando, THE SYSTEM SHALL detenerlos igual y terminar con 128 más la señal.
- RF-16: WHEN se pide la ayuda, THE SYSTEM SHALL mostrar los plugins activos y sus comandos.
- RF-17: WHEN se pregunta `supports <plugin>`, THE SYSTEM SHALL responder afirmativamente solo si el plugin está instalado, activo y es compatible.
- RF-18: IF hay otra instalación, actualización, activación, desactivación o eliminación en curso, THEN THE SYSTEM SHALL rechazar la nueva y decirlo.
- RF-19: IF la descarga o la construcción de un plugin supera 10 minutos o se interrumpe, THEN THE SYSTEM SHALL detenerla con los procesos que lanzó y dejar lo que había.

## Non-functional requirements
- La gestión usa `devbooster plugin <install|list|update|enable|disable|remove>`.
- Un uso, manifiesto o registro no válido termina con código 2; un plugin que no se pudo ejecutar o que DevBooster detuvo por un límite, con 1; una interrupción del usuario, al ejecutar, instalar o actualizar, con 128 más la señal. Excepciones: la ayuda termina con 0 y `supports` responde con 1 sin salida.
- Con el registro ilegible, la gestión y la ejecución de plugins terminan con 2 sin reescribirlo, la ayuda avisa y los comandos del núcleo no cambian.
- Sin plugins instalados, los comandos del núcleo no leen ningún archivo de plugins salvo cuando el nombre escrito no es del núcleo, en la ayuda o en `supports` de un nombre desconocido.

## Crear y comprobar (017-plugin-create, `specs/archive/017-plugin-create/`)
- 017 INV-1: `plugin create` nunca sobrescribe ni borra archivos existentes.
- 017 INV-2: `plugin test` no modifica la carpeta comprobada ni los plugins instalados.
- 017 INV-3: `plugin create` y `plugin test` nunca ejecutan un comando de un plugin.

#### Crear (H1)
- 017 RF-1: WHEN el usuario ejecuta `devbooster plugin create <nombre> --path <carpeta>`, THE SYSTEM SHALL crear el plugin en `<carpeta>/<nombre>`, con los nombres de carpeta que falten, y decir dónde quedó y los siguientes pasos.
- 017 RF-2: IF falta el nombre o `--path`, THEN THE SYSTEM SHALL no crear nada y terminar con código 2.
- 017 RF-3: IF el nombre no cumple el formato de la spec 016 (RF-1), es del núcleo o está reservado (RF-7), THEN THE SYSTEM SHALL no crear nada y decir por qué.
- 017 RF-4: IF `<carpeta>/<nombre>` existe y no es una carpeta vacía, o no se puede escribir, THEN THE SYSTEM SHALL dejar lo que había y decir por qué.
- 017 RF-5: THE SYSTEM SHALL generar un plugin en TypeScript con manifiesto, construcción declarada, un comando de ejemplo que responde según el protocolo y un test de ese comando.
- 017 RF-6: THE SYSTEM SHALL crear solo archivos, sin instalar dependencias, construir ni instalar el plugin.

#### Comprobar (H2)
- 017 RF-7: WHEN el usuario ejecuta `devbooster plugin test <carpeta>` y el plugin cumple, THE SYSTEM SHALL construirlo como al instalar desde carpeta (spec 016, RF-2), decir que cumple y terminar con 0.
- 017 RF-8: IF el manifiesto falta o no es válido, THEN THE SYSTEM SHALL decir qué está mal y terminar con 2 sin construir.
- 017 RF-9: IF la construcción falla, o después de ella la entrada declarada falta o queda fuera del plugin, THEN THE SYSTEM SHALL decir la causa y terminar con 1.
- 017 RF-10: IF la construcción supera 10 minutos o el usuario la interrumpe, THEN THE SYSTEM SHALL detenerla con los procesos que lanzó y terminar con 1 en el primer caso y con 128 más la señal en el segundo.

- Los códigos son 0 correcto, 1 no se pudo crear o el plugin no cumple, 2 uso, nombre o manifiesto no válido.
- Los comandos e invariantes de la spec 016 no cambian.

## Ver lo que ofrece un repositorio (019-plugin-list-remote, `specs/archive/019-plugin-list-remote/`)
- 019 INV-1: `plugin list-remote` no construye, instala ni ejecuta nada del repositorio.
- 019 INV-2: `plugin list-remote` no modifica los plugins instalados, su configuración ni su estado, y no deja la descarga.
- 019 INV-3: Los comandos, salidas y códigos existentes no cambian.

- 019 RF-1: WHEN el usuario ejecuta `devbooster plugin list-remote <url>`, THE SYSTEM SHALL mostrar de cada plugin del repositorio su nombre, su subcarpeta, la versión más alta entre las etiquetas `<nombre>-vX.Y.Z` y la versión instalada de ese mismo repositorio y subcarpeta, o que no está instalado.
- 019 RF-2: THE SYSTEM SHALL considerar plugin toda carpeta de la rama principal, incluida la raíz, que tenga `devbooster-plugin.json`, salvo las que están dentro de `node_modules`.
- 019 RF-3: IF un plugin no tiene ninguna etiqueta `<nombre>-vX.Y.Z`, THEN THE SYSTEM SHALL listarlo marcado como sin etiqueta.
- 019 RF-4: IF el manifiesto de una carpeta no es válido, THEN THE SYSTEM SHALL listar la carpeta con el motivo y seguir con las demás.
- 019 RF-5: WHEN el usuario no indica URL, THE SYSTEM SHALL listar cada repositorio distinto del que haya un plugin instalado desde Git, activo o desactivado, diciendo a qué repositorio pertenece cada plugin.
- 019 RF-6: IF no se indica URL y no hay ningún plugin instalado desde Git, THEN THE SYSTEM SHALL pedir la URL y terminar con código 2.
- 019 RF-7: IF un repositorio no responde, pide credenciales que Git no tiene o su descarga supera 10 minutos, THEN THE SYSTEM SHALL decir cuál y por qué, listar los demás y terminar con código 1.
- 019 RF-8: WHEN el usuario interrumpe el comando, THE SYSTEM SHALL detener la descarga con los procesos que lanzó y terminar con 128 más la señal.
- 019 RF-9: WHERE el usuario pide `--json`, THE SYSTEM SHALL escribir en la salida estándar solo un documento JSON con los mismos datos y los repositorios que fallaron, con los mismos códigos de salida.
- 019 RF-10: IF la URL lleva usuario, contraseña o token, o tiene la forma `transporte::dirección`, THEN THE SYSTEM SHALL terminar con código 2 sin mostrarla ni usarla.
- 019 RF-11: THE SYSTEM SHALL mostrar los textos que vienen del repositorio o de Git sin caracteres de control.

- Los códigos son 0 correcto, 1 algún repositorio falló, 2 uso, URL no válida o registro ilegible.
- También se rechazan las URL `http(s)` con `?` o `#` y las de `http`, `ssh` o `file` sin `//`.

## Límites conocidos
- Un cerrojo con más de 15 minutos se da por libre.
- Dos actualizaciones durante un comando largo pueden borrar su carpeta.
- Un proceso hijo que abre su propia sesión escapa a la detención.
- Instalar desde carpeta con construcción copia los archivos sin seguimiento que Git no ignore, secretos incluidos.
- Un repositorio que contiene `HOME` no se copia.
- Un plugin con construcción dentro de una carpeta que Git ignora no se puede comprobar ni instalar.
- El plugin generado no se ha construido con el `npm` real.
- Un origen con token escrito a mano en el registro se mostraría en `list-remote`.
- Sin probar: Windows.
