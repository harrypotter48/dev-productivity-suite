# Spec 016 — Plugins externos: instalar, encontrar y lanzar
> Status: approved (dueño, 2027-01-02) · Tier: feature · DoD: critical · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: none — el dueño pide plugins propios, en un monorepo privado, sin modificar ni recompilar DevBooster
Artifacts: spec+plan+tasks

## Context and goal
Hoy toda capacidad nueva entra en el núcleo y llega a todos los usuarios, la usen o no. El objetivo es que un comando pueda vivir fuera de DevBooster, instalarse a mano y ejecutarse como `devbooster <plugin> <comando>`. El núcleo solo instala, encuentra y lanza; lo demás es del plugin.

Un **plugin** es una carpeta con un manifiesto que dice su nombre, su versión, la versión del protocolo y sus comandos. Es código de confianza: instalarlo le da los permisos del usuario.

## Users / actors
- El dueño, que escribe, instala y usa sus plugins.
- Los agentes y scripts que llaman a sus comandos.
- Rigorkit, que pregunta con `supports` si una capacidad está disponible.

## User stories
- H1: Como desarrollador quiero instalar un plugin desde una carpeta o un repositorio Git sin recompilar DevBooster.
- H2: Como desarrollador quiero actualizar, desactivar y eliminar plugins.
- H3: Como desarrollador quiero ejecutar los comandos de un plugin como los de DevBooster, sin que un plugin colgado bloquee mi terminal.

## Acceptance
Con un plugin de ejemplo en una subcarpeta de un repositorio Git privado: se instala, aparece en la lista, su comando recibe los argumentos tal como se escribieron y devuelve su salida y su código; se actualiza, se desactiva y se elimina. Sin plugins instalados, DevBooster responde igual que antes.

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

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | manifiesto válido | instalar | se acepta |
| RF-1.E1 | edge | manifiesto sin comandos | instalar | se rechaza |
| RF-1.E2 | edge | nombre `Demo`, `1x` o `a_b` | instalar | se rechaza |
| RF-1.F1 | failure | protocolo 99 | instalar | se rechaza y dice qué protocolos admite |
| RF-1.S1 | security | entrada del plugin que apunta fuera de su carpeta | instalar | se rechaza |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | carpeta con un plugin | instalar | queda listado y ejecutable |
| RF-2.E1 | edge | se borra la carpeta de origen | ejecutar | sigue funcionando |
| RF-2.F1 | failure | la construcción falla | instalar | error con la salida; no queda instalado |
| RF-2.S1 | security | el resultado a guardar contiene un enlace que sale del repositorio | instalar | no se copia el destino y se rechaza |
| RF-2.E2 | edge | plugin de un monorepo que usa un paquete compartido del mismo repositorio | instalar y borrar el origen | funciona |
| RF-2.E3 | edge | carpeta sin repositorio y sin construcción declarada | instalar | se copia y funciona |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | plugin enlazado y cambiado | ejecutar | se usa el cambio |
| RF-3.E1 | edge | manifiesto enlazado que añade un comando | ejecutar ese comando | funciona sin reinstalar |
| RF-3.F1 | failure | la carpeta enlazada ya no existe | ejecutar | error con la ruta |
| RF-3.S1 | security | el manifiesto enlazado cambia su nombre a `check` o al de otro plugin | `devbooster check` o ese otro | corre el de siempre, no el renombrado |
| RF-3.F2 | failure | el manifiesto enlazado pasa a ser inválido, pide otro protocolo o cambia de nombre | ejecutar | código 2 con la causa; no corre su código |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | repositorio con el plugin en `plugins/demo` | instalar con referencia | queda instalado ese commit |
| RF-4.E1 | edge | la etiqueta se mueve después de instalar | ejecutar | sigue el commit instalado |
| RF-4.F1 | failure | referencia o subcarpeta inexistente | instalar | error; nada instalado |
| RF-4.S1 | security | subcarpeta `../x`, transporte que ejecuta comandos o repositorio con hooks | instalar | se rechaza o no se ejecuta el hook |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | etiquetas `demo-v1.0.0` y `demo-v1.2.0` | instalar sin referencia | 1.2.0 |
| RF-5.E1 | edge | `demo-v1.9.0`, `demo-v1.10.0` y etiquetas de otro plugin | instalar | 1.10.0 |
| RF-5.F1 | failure | ninguna etiqueta del plugin | instalar sin referencia | error que pide una referencia |
| RF-5.S1 | security | la etiqueta dice 2.0.0 y el manifiesto 1.0.0 | instalar | se rechaza |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | repositorio privado y credencial configurada en Git | instalar | se instala |
| RF-6.E1 | edge | repositorio público sin credenciales | instalar | se instala |
| RF-6.F1 | failure | privado sin credencial | instalar | error sin preguntar |
| RF-6.S1 | security | URL con contraseña o token dentro | instalar | se rechaza y no se muestra ni se guarda |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | nombre libre | instalar | se instala |
| RF-7.E1 | edge | mismo nombre y mismo origen | reinstalar | sustituye la versión anterior |
| RF-7.F1 | failure | nombre `check` o `plugin` | instalar | se rechaza |
| RF-7.S1 | security | mismo nombre desde otro origen | instalar | se rechaza sin tocar el instalado |
| RF-7.E2 | edge | nombre `init`, `validate`, `git-compact` o `verify-tests` | instalar | se rechaza |
| RF-7.E3 | edge | plugin instalado cuyo nombre el núcleo ya usa | ejecutarlo y listar | corre el del núcleo; la lista lo señala |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | dos plugins | listar | ambos con sus datos |
| RF-8.E1 | edge | ninguno | listar | lo dice y termina con 0 |
| RF-8.F1 | failure | registro ilegible | listar | error con la ruta; no lo reescribe |
| RF-8.S1 | security | un plugin que escribe un archivo al arrancar | listar | el archivo no aparece |
| RF-8.F2 | failure | registro ilegible | ejecutar un plugin, instalar, ayuda, `supports demo` y `check` | 2, 2, ayuda con aviso, 1 sin salida y `check` igual que siempre |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | hay una versión más alta | actualizar | pasa a ella |
| RF-9.E1 | edge | la instalada es igual o mayor que la etiqueta más alta | actualizar | lo dice; no cambia nada |
| RF-9.F1 | failure | la nueva no construye | actualizar | sigue la anterior |
| RF-9.E2 | edge | un comando del plugin está corriendo | actualizar | el comando termina bien y el siguiente usa la nueva |
| RF-9.E3 | edge | plugin instalado desde carpeta | actualizar | código 2 que pide reinstalar; no cambia nada |
| RF-9.S1 | security | la etiqueta ya instalada ahora apunta a otro commit | actualizar | no la instala y lo avisa |
| RF-9.F2 | failure | origen inaccesible o sin etiquetas del plugin | actualizar | código 1 si no se llega al origen, 2 si no hay etiquetas; no cambia nada |
| RF-9.E4 | edge | plugin desactivado | actualizar o reinstalar | sigue desactivado |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | plugin desactivado y reactivado | ejecutar | funciona |
| RF-10.E1 | edge | desactivar dos veces | desactivar | termina bien |
| RF-10.F1 | failure | plugin no instalado | activar | error |
| RF-10.S1 | security | plugin desactivado | ejecutar o `supports` | no corre su código |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | plugin instalado | eliminar | ya no se lista; config y estado quedan |
| RF-11.E1 | edge | plugin enlazado | eliminar | la carpeta del usuario no se toca |
| RF-11.F1 | failure | plugin no instalado | eliminar | error |
| RF-11.S1 | security | nombre `../x` | eliminar | error; no se borra nada |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | plugin activo | `devbooster demo eco a b` | recibe `eco`, `a`, `b` y las carpetas |
| RF-12.E1 | edge | argumentos con espacios, comillas, `--help` y vacíos | ejecutar | llegan sin cambios |
| RF-12.E2 | edge | variable de entorno definida y proyecto que fija otra versión de DevBooster | ejecutar | el plugin ve la variable y lo lanza la versión invocada |
| RF-12.F1 | failure | comando que el plugin no declara | ejecutar | código 2 con los comandos disponibles |
| RF-12.S1 | security | argumento `; rm x` | ejecutar | llega como texto; no hay shell |
| RF-12.E3 | edge | texto enviado por un pipe | ejecutar | el plugin no lo recibe y no queda esperando |
| RF-12.E4 | edge | `devbooster demo` y `devbooster demo --help` | ejecutar | lista sus comandos; códigos 2 y 0 |
| RF-12.F2 | failure | nombre que no es del núcleo ni de un plugin | ejecutar | la misma salida y código que en 2.1.0 |
### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | responde texto y 0 | ejecutar | texto y código 0 |
| RF-13.E1 | edge | responde texto grande dentro del límite y código 3, con la salida cortada por un pipe | ejecutar | código 3, sin error por el pipe |
| RF-13.F1 | failure | escribe avisos por su canal de error | ejecutar | se ven y no rompen la respuesta |
| RF-13.F2 | failure | plugin instalado con un protocolo que ya no se admite | ejecutar, ayuda y `supports` | 2 pidiendo actualizar, la ayuda lo señala y `supports` responde 1 |
| RF-13.S | n/a — la salida es de un plugin de confianza; no concede permisos | | | |
### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | responde con error propio y código 1 | ejecutar | su mensaje y 1 |
| RF-14.E1 | edge | respuesta vacía con salida 0 | ejecutar | error; no cuenta como éxito |
| RF-14.F1 | failure | muere por una señal | ejecutar | error con la señal |
| RF-14.S1 | security | respuesta con claves o tipos no previstos | ejecutar | se rechaza |
### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | termina dentro de los límites | ejecutar | sin cambios |
| RF-15.E1 | edge | su manifiesto pide más tiempo para un comando | ejecutar | se aplica ese tiempo |
| RF-15.F1 | failure | no termina nunca | ejecutar | se detiene y dice el límite |
| RF-15.S1 | security | deja un proceso hijo vivo | detener | el hijo también muere |
| RF-15.E2 | edge | 10 MB justos y 10 MB más un byte, repartidos entre los dos canales | ejecutar | el primero pasa; el segundo se detiene |
| RF-15.F2 | failure | Ctrl+C con un proceso hijo vivo | interrumpir | mueren los dos; código 130 |
### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | plugin activo | ayuda | aparece con sus comandos |
| RF-16.E1 | edge | sin plugins | ayuda | igual que antes más la gestión de plugins |
| RF-16.F1 | failure | un plugin con manifiesto roto | ayuda | la ayuda sale y lo señala |
| RF-16.S1 | security | descripción con secuencias de control | ayuda | se muestran sin efecto |
### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | plugin activo | `supports demo` | `devbooster-supports-v1` |
| RF-17.E1 | edge | plugin desactivado | `supports demo` | código 1 sin salida |
| RF-17.F1 | failure | manifiesto roto | `supports demo` | código 1 sin salida |
| RF-17.S1 | security | carpeta actual con un manifiesto `demo` sin instalar | `supports demo` | código 1 |
### RF-18
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-18.H1 | happy | la anterior terminó | instalar | se instala |
| RF-18.E1 | edge | la anterior se interrumpió a la fuerza | instalar | no queda bloqueado para siempre |
| RF-18.F1 | failure | otra en curso | instalar | código 2 sin cambiar nada |
| RF-18.S | n/a — exclusión entre procesos del mismo usuario; no hay permisos que separar | | | |
### RF-19
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-19.H1 | happy | construcción dentro del límite | instalar | se instala y se ve su salida |
| RF-19.E1 | edge | actualización interrumpida con Ctrl+C | actualizar | código 130; sigue la versión anterior y se puede volver a intentar |
| RF-19.F1 | failure | construcción o descarga que no termina | instalar | a los 10 minutos se detiene, código 1 |
| RF-19.S1 | security | la construcción deja un proceso hijo | detener | el hijo también muere |

## Out of scope
- `devbooster create plugin` y las pruebas de conformidad: 017.
- Sacar `brain` a un plugin: 018 (ruptura de compatibilidad).
- Sandbox y permisos declarados, firmas, registro de paquetes, actualización automática.
- Plugins de reglas de `check` (BP-39); `check` nunca ejecuta un plugin.
- Plugins que preguntan por la terminal o que quedan corriendo; procesos persistentes.
- Lenguajes distintos de Node; Windows sin comprobar.
- Planificación, colas, agentes o modelos.

## Completion criteria
- Todos los escenarios probados y en verde; ninguno sin test.
- Demostración manual del flujo de «Acceptance» con un repositorio privado real.
- Regresión: los comandos y `supports` del núcleo responden igual que en 2.1.0.

## Questions and answers
1. ¿Qué hace el núcleo? → Solo instala, encuentra y lanza (dueño).
2. ¿Confianza en el código de un plugin? → Son del dueño; no le preocupa el código malicioso (dueño).
3. ¿Dónde viven? → En un monorepo privado (dueño).
4. Propuesto y no objetado: sin permisos declarados; se mantienen los límites de tiempo y salida; DevBooster construye al instalar; invocación `devbooster <plugin> <comando>` con prioridad del núcleo; un tag por plugin; `brain` se migra aparte.
5. ¿Tiempo y salida máximos? → 5 minutos y 10 MB, ampliable el tiempo por comando en el manifiesto (dueño).
6. ¿Plugins que preguntan por la terminal o quedan corriendo? → No (dueño).
7. ¿Versión, entorno, `update`, concurrencia y nombres? → Los comandos usan la versión invocada y heredan el entorno; `update` solo para Git; dos operaciones a la vez se rechazan; nombres en minúsculas, números y guiones (dueño).
8. ¿Nivel? → Crítico, con revisión de especificación, arquitectura y seguridad (dueño).
9. ¿Instalación colgada? → Se corta a los 10 minutos; Ctrl+C también cancela (dueño).

## Delivery evidence
- 2027-01-02, local (macOS), rama `feat/016-plugins-externos`: `yarn test src` 98 suites en verde y 1 omitida (1340 tests, 5 omitidos, 4 todo); `yarn build`, `yarn lint`, trace, tests congelados y 94 escenarios en verde.
- Las correcciones de las últimas revisiones no se volvieron a revisar.
- Aceptado por el dueño (2027-01-02). La demostración con el repositorio privado real queda diferida a la migración de `brain` a plugin (018).
