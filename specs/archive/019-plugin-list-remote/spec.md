# Spec 019 — Ver qué plugins ofrece un repositorio: `plugin list-remote`
> Status: delivered, aceptada por el dueño (2027-01-02) · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: none — el dueño lo pide al probar la instalación desde Git de su monorepo privado
Artifacts: spec+tasks

## Context and goal
`plugin list` solo muestra lo instalado: para saber qué hay en un repositorio de plugins hay que abrirlo. El objetivo es listar lo que ofrece un repositorio Git antes de instalar nada.

## Users / actors
- El dueño, que mantiene sus plugins en un monorepo privado.
- Los agentes y scripts que deciden qué instalar.

## User stories
- H1: Como usuario quiero ver los plugins de un repositorio para saber cuál instalar y cuál tiene versión nueva.

## Acceptance
`devbooster plugin list-remote <url del monorepo>` muestra `brain` con su última versión etiquetada, la instalada y su subcarpeta; sin URL muestra lo mismo a partir de los plugins instalados desde Git. Ningún código del repositorio se ejecuta.

## Invariants
- INV-1: `plugin list-remote` no construye, instala ni ejecuta nada del repositorio.
- INV-2: `plugin list-remote` no modifica los plugins instalados, su configuración ni su estado, y no deja la descarga.
- INV-3: Los comandos, salidas y códigos existentes no cambian.

## Functional requirements (EARS)
- RF-1: WHEN el usuario ejecuta `devbooster plugin list-remote <url>`, THE SYSTEM SHALL mostrar de cada plugin del repositorio su nombre, su subcarpeta, la versión más alta entre las etiquetas `<nombre>-vX.Y.Z` y la versión instalada de ese mismo repositorio y subcarpeta, o que no está instalado.
- RF-2: THE SYSTEM SHALL considerar plugin toda carpeta de la rama principal, incluida la raíz, que tenga `devbooster-plugin.json`, salvo las que están dentro de `node_modules`.
- RF-3: IF un plugin no tiene ninguna etiqueta `<nombre>-vX.Y.Z`, THEN THE SYSTEM SHALL listarlo marcado como sin etiqueta.
- RF-4: IF el manifiesto de una carpeta no es válido, THEN THE SYSTEM SHALL listar la carpeta con el motivo y seguir con las demás.
- RF-5: WHEN el usuario no indica URL, THE SYSTEM SHALL listar cada repositorio distinto del que haya un plugin instalado desde Git, activo o desactivado, diciendo a qué repositorio pertenece cada plugin.
- RF-6: IF no se indica URL y no hay ningún plugin instalado desde Git, THEN THE SYSTEM SHALL pedir la URL y terminar con código 2.
- RF-7: IF un repositorio no responde, pide credenciales que Git no tiene o su descarga supera 10 minutos, THEN THE SYSTEM SHALL decir cuál y por qué, listar los demás y terminar con código 1.
- RF-8: WHEN el usuario interrumpe el comando, THE SYSTEM SHALL detener la descarga con los procesos que lanzó y terminar con 128 más la señal.
- RF-9: WHERE el usuario pide `--json`, THE SYSTEM SHALL escribir en la salida estándar solo un documento JSON con los mismos datos y los repositorios que fallaron, con los mismos códigos de salida.
- RF-10: IF la URL lleva usuario, contraseña o token, o tiene la forma `transporte::dirección`, THEN THE SYSTEM SHALL terminar con código 2 sin mostrarla ni usarla.
- RF-11: THE SYSTEM SHALL mostrar los textos que vienen del repositorio o de Git sin caracteres de control.

## Non-functional requirements
- La descarga usa las mismas reglas que `plugin install` desde Git (spec 016, INV-1 y RF-6): mismos transportes, sin hooks y sin preguntar credenciales.
- Los códigos son 0 correcto (también si no hay plugins), 1 algún repositorio falló, 2 uso, URL no válida o registro ilegible.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | repo con `brain-v1.0.0` y `brain-v1.1.0`, instalada 1.0.0 | list-remote con su URL | `brain`, 1.1.0, instalada 1.0.0, su subcarpeta |
| RF-1.E1 | edge | `brain` instalado desde otro repo | list-remote | figura como no instalado desde este |
| RF-1.F1 | failure | repo sin ningún plugin | list-remote | lo dice y termina con 0 |
| RF-1.S1 | security | URL que empieza por `-` o transporte no admitido | list-remote | código 2 sin ejecutar Git con ella |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | plugins en `plugins/a` y `tools/b` | list-remote | aparecen los dos |
| RF-2.E1 | edge | manifiesto en la raíz y otro en `node_modules` | list-remote | solo el de la raíz |
| RF-2.F1 | failure | un `devbooster-plugin.json` que es una carpeta | list-remote | no cuenta como plugin |
| RF-2.S1 | security | manifiesto que es un enlace a un archivo de fuera | list-remote | no se lee el destino |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | plugin sin etiquetas | list-remote | aparece como sin etiqueta |
| RF-3.E1 | edge | solo etiquetas de otro plugin | list-remote | aparece como sin etiqueta |
| RF-3.F1 | failure | etiqueta `brain-vlatest` | list-remote | no cuenta como versión |
| RF-3.S | security | n/a — solo compara nombres de etiquetas | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | un manifiesto válido y otro roto | list-remote | el válido y la carpeta rota con motivo; 0 |
| RF-4.E1 | edge | todos los manifiestos rotos | list-remote | todas las carpetas con motivo; 0 |
| RF-4.F1 | failure | manifiesto que no es JSON | list-remote | motivo, sin detenerse |
| RF-4.S1 | security | nombre de plugin `../x` | list-remote | se trata como no válido |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | plugins de dos repos | list-remote sin URL | los dos repos, cada uno identificado |
| RF-5.E1 | edge | dos plugins del mismo repo, uno desactivado | list-remote sin URL | el repo se lista una vez |
| RF-5.F1 | failure | registro ilegible | list-remote | código 2 sin reescribirlo |
| RF-5.S | security | n/a — solo usa orígenes que el usuario ya instaló | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | nada instalado | list-remote sin URL | pide la URL, código 2 |
| RF-6.E1 | edge | solo plugins de carpeta o enlazados | list-remote sin URL | pide la URL, código 2 |
| RF-6.F1 | failure | nada instalado, con `--json` | list-remote sin URL | código 2 y error por la salida de errores |
| RF-6.S | security | n/a — no accede a ningún repositorio | | |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | dos repos, uno no existe | list-remote sin URL | lista el bueno, nombra el malo, 1 |
| RF-7.E1 | edge | el único repo no existe | list-remote con URL | lo nombra, 1 |
| RF-7.F1 | failure | la descarga supera el límite | list-remote | se detiene y cuenta como fallo |
| RF-7.S1 | security | el repo pide contraseña | list-remote | falla sin preguntar |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | descarga en curso | el usuario interrumpe | 128 más la señal |
| RF-8.E1 | edge | varios repos | interrumpe en el primero | no sigue con el resto |
| RF-8.F1 | failure | Git lanzó un proceso hijo | interrumpe | el hijo también se detiene |
| RF-8.S | security | n/a — la interrupción no cruza fronteras de confianza | | |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | repo con plugins | list-remote `--json` | JSON con los mismos datos |
| RF-9.E1 | edge | repo sin plugins | `--json` | JSON con lista vacía |
| RF-9.F1 | failure | un repo falla | `--json` | JSON con el fallo, código 1 |
| RF-9.S1 | security | subcarpeta con secuencias de escape | `--json` | el JSON no lleva caracteres de control |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | URL `https://user:token@host/repo` | list-remote | código 2 y el token no aparece |
| RF-10.E1 | edge | URL SSH `ssh://git@host/me/mono.git` | list-remote | se admite |
| RF-10.F1 | failure | la misma URL con token y `--json` | list-remote | código 2, sin el token en ninguna salida |
| RF-10.S1 | security | `ext::sh -c …` | list-remote | código 2 y no se ejecuta nada |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | subcarpeta con secuencias de escape | list-remote | no llegan a la terminal |
| RF-11.E1 | edge | manifiesto roto cuyo motivo cita saltos de línea | list-remote | ocupa una sola línea |
| RF-11.F1 | failure | Git falla con un mensaje de varias líneas | list-remote | se muestra sin caracteres de control |
| RF-11.S | security | n/a — RF-11.H1 ya usa una entrada hostil | | |

## Out of scope
- Instalar o actualizar desde el listado.
- Buscar en una referencia distinta de la rama principal (`--ref`).
- Guardar repositorios sin plugins instalados.
- Descripción y comandos de cada plugin.

## Questions and answers
- ¿De dónde sale el repositorio? URL opcional; sin ella, los repositorios de los plugins instalados.
- ¿Qué carpetas cuentan? Toda carpeta con manifiesto.
- ¿Plugin sin etiqueta? Aparece marcado.
- ¿Un repositorio falla? Se muestran los demás y termina con error.
- ¿Salida? Texto y `--json`.
- Propuesto sin preguntar, se decide al aprobar: manifiesto roto se lista y no cambia el código (RF-4); "instalado" exige mismo repositorio y subcarpeta (RF-1); repositorio sin plugins termina con 0.

## Clarification
- Enmienda 2027-01-02 (dueño): las URL con credenciales se rechazan como en `plugin install`; RF-10 contradecía esa regla. Se divide en RF-10 y RF-11.
- Fecha: 2027-01-02 · Revisión: autoauditoría (ambigüedad, contradicción, escenarios, constitución), sin revisor independiente.
- Sin hallazgos altos ni medios. Veredicto: listo para plan, pendiente de la aprobación del dueño.
