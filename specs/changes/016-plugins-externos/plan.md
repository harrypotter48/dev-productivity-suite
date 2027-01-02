# Technical plan — 016-plugins-externos

## Current context
- `main` intercepta `supports`, `list`, `code`, `git`, `verify` y `brain` antes de commander (`src/main.ts:31-84`); el resto carga infraestructura, aplica la versión fijada (`src/main.ts:131-139`) y entra en `runCLI`.
- `isSupportsRequest` es puro y no lee el proyecto (`src/infrastructure/cli/supports.ts:5-20`). Rigorkit exige varias de sus respuestas.
- Reutilizable: `compareVersions` (`src/domain/rules/version.ts`). `GitRepositoryFiles` no: hereda las variables `GIT_*` y trata cualquier fallo de Git como «no hay repositorio» (`src/infrastructure/git/GitRepositoryFiles.ts:32-53`). El origen de plugins hace sus propias llamadas; solo sin `.git` hacia arriba no hay repositorio, y un fallo de Git es un error.
- La base es `main` (2.1.0); la rama actual va por detrás.
- No reutilizable: `ConfigValidator` cae a un esquema permisivo (`src/infrastructure/config/ConfigValidator.ts:19-29`); `ProcessSynthRunner` usa shell (`src/infrastructure/synth/ProcessSynthRunner.ts:33-39`), aunque su parada por grupo de procesos sirve de referencia.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/domain/plugins/` (nuevo) | Nombre y comandos válidos, nombres del núcleo, respuesta del protocolo, elección de etiqueta, transiciones del registro. Sin E/S | RF-1, 5, 7, 9, 10, 13 |
| `src/domain/ports/Plugin{Store,Source,Builder,Runner,Contract}.ts` | Puertos; `PluginContract` valida manifiesto y respuesta | RF-1, RF-13 |
| `src/application/{mutations,queries}/*plugin*.ts` | Instalar, actualizar, activar, eliminar, listar, ejecutar, `supports` | RF-2..14, 16, 17 |
| `src/infrastructure/plugins/` (nuevo) | Registro en disco y bloqueo; origen carpeta y Git; construcción; proceso del plugin | RF-2..6, 14, 15, 18, 19 |
| `src/infrastructure/cli/commands/plugin/` | `devbooster plugin …`, registrado en commander | RF-2, 8..11 |
| `src/main.ts` | Despacho de plugins y `supports` de plugins | RF-12, 17, INV-1, INV-2, INV-4 |
| `src/infrastructure/cli/DevBoosterCLI.ts` | `runCLI` recibe una función que `addHelpText` llama solo al mostrar la ayuda, así `check` no lee el registro; `plugin` entra en la lista de errores de uso con código 2 | RF-16 |
| `src/infrastructure/cli/supports.ts`, `run-helper.ts` | Exportan los nombres que ya responden; `main` junta con ellos y los de commander la lista del núcleo y la pasa a los casos de uso | RF-7 |
| `plugin.schema.json`, `package.json` `files` | Única autoridad del formato del manifiesto y de la respuesta; la aplica con AJV el adaptador de `PluginContract`. El dominio solo añade lo que un esquema no expresa (nombres reservados) | RF-1, RF-13 |

## Data model
Todo bajo `~/.devbooster/` (`os.homedir()`, solo si es absoluto):
```text
registry.json                 { schema: 1, plugins: { <name>: Entry } }
lock/                         exclusión; guarda el pid
plugins/<id>/                 una carpeta por instalación; el nombre no forma parte de la ruta
config/<name>/  state/<name>/ sobreviven a `remove`
```
`Entry`: `version, protocol, enabled, kind (folder|link|git), origin, path, commit?, tag?, dir?, previousDir?`. `origin` es una URL o una ruta absoluta. `dir` es la carpeta de la instalación; un enlace no la tiene, y `origin` es la carpeta del usuario.

Manifiesto `devbooster-plugin.json`, sin claves extra:
```json
{ "name": "demo", "version": "1.0.0", "protocol": 1, "entry": "dist/main.js",
  "build": [["yarn", "install", "--immutable"], ["yarn", "build"]],
  "commands": [{ "name": "eco", "description": "…", "timeoutSeconds": 900 }] }
```
`build` es opcional. `timeoutSeconds` solo puede subir los 300 por defecto.

## Algorithms
**Despacho** (`main`), con `name = argv[0]`:
```text
núcleo o empieza por "-"         → camino actual, sin leer plugins
registro ausente o sin <name>    → camino actual
registro ilegible                → 2 con la ruta
desactivado / protocolo viejo    → 2 con el arreglo
si no                            → leer manifiesto, validar, lanzar
```
**Instalar** desde Git o carpeta, con el bloqueo tomado:
```text
dir = plugins/<id aleatorio>             (se construye donde se queda)
git:     sin referencia, leer el nombre en la rama principal → elegir etiqueta → clonar ese commit en dir
carpeta: con build → copiar lo que Git lista del repositorio; sin build → copiar la carpeta. Los enlaces se copian como enlaces, nunca se siguen
validar manifiesto y nombre → build en la subcarpeta
sobre el resultado: manifiesto otra vez (mismo nombre en todos los pasos), todo enlace y `entry` resuelven dentro de dir
registry.json: escribir temporal y renombrar   ← único punto de cambio
cualquier fallo antes: borrar dir
```
Al actualizar, el nombre debe seguir siendo el mismo y la carpeta anterior pasa a `previousDir`, porque puede estar en uso. Cada operación con el bloqueo borra las carpetas de `plugins/` que el registro no nombra, también las de una instalación matada. `remove` borra `dir` y `previousDir`.

**Enlazar:** construir en la carpeta del usuario y registrar su ruta. Nunca se borra nada de ella, tampoco si falla.

**Lanzar:** volver a leer y validar el manifiesto, comprobar el nombre registrado y que `entry` resuelve dentro de la instalación (o del repositorio enlazado). Correr `process.execPath <entry absoluto>` en un grupo de procesos propio, sin shell, con el `cwd` del usuario y su entorno. Entra la petición por stdin; stdout se acumula; stderr se reenvía en vivo. Los dos cuentan para los 10 MB. Al vencer el tiempo, pasar el límite o recibir una señal se mata el grupo. Al salir el plugin también, para no dejar hijos.

**Bloqueo:** archivos `lock/<n>` con pid y hora, creados completos y en exclusiva (`link` desde un temporal). Manda el `<n>` más alto, que está libre si se marcó como terminado, su proceso no existe o tiene más de 15 minutos. Tomarlo es crear `<n+1>`: solo uno lo consigue.

**Aislamiento de la carpeta actual (INV-1):**
- Git de plugins corre con `cwd` en `~/.devbooster/` y sin las variables `GIT_*` heredadas, salvo `GIT_SSH` y `GIT_SSH_COMMAND`.
- `build` busca sus programas en un `PATH` sin entradas relativas.
- Si `registry.json` está versionado en un repositorio Git (por ejemplo `HOME` igual al checkout), no cuenta como instalado: 2 con el motivo.

## Contracts
Petición: `{ "protocol": 1, "command": "eco", "args": [], "cwd": "…", "configDir": "…", "stateDir": "…" }`.
Respuesta: `{ "protocol": 1, "output": "texto", "exitCode": 0 }`, sin claves extra, `exitCode` entero de 0 a 255.
Manifiesto, petición y respuesta son el contrato público de la versión 1.

## Decisions
- **La instalación es una copia del repositorio construido** y se ejecuta desde su subcarpeta, frente a exigir un paquete autocontenido: tu monorepo funciona sin empaquetador. Coste: disco por plugin.
- `build` como listas de argumentos sin shell, frente a una línea de shell.
- `~/.devbooster/`, frente a `~/.dev-productivity-suite/`: esa carpeta la gestiona rigorkit (`lib/devbooster.sh`) y sustituye releases.
- AJV con esquema que falla si no carga, frente al respaldo permisivo.
- Git sin shell, sin hooks ni `fsmonitor`, sin submódulos, transportes `https:ssh:file`, sin preguntas (`GIT_TERMINAL_PROMPT=0`, ssh en modo batch si no hay `GIT_SSH_COMMAND`). Fuente: `specs/learnings/005-git-ejecuta-codigo-configurable.md`.
- Una referencia que empieza por `-` y una URL http(s) con usuario o contraseña se rechazan.
- Sin dependencias nuevas.

## Constitution
- Principio 3: el despacho de plugins es una intercepción más en `main`; al archivar hay que actualizar el principio y `specs/baselines/cli.md`.
- Principios 1, 2, 6 y 8 se cumplen. No se toca la ruta crítica del generador.

## Test strategy
- Archivos `src/__tests__/016-<tema>.test.ts`; cada título empieza por su escenario y el archivo cita `016-plugins-externos`.
- Integración con `HOME` temporal, plugins de ejemplo generados y repositorios Git locales. Sin red.
- Los límites de 5 y 10 minutos y los transportes permitidos se inyectan, para probarlos en segundos.
- RF-6: servidor HTTP local que pide credencial y un `credential.helper` en el `HOME` temporal.
- INV-4: un plugin que deja un archivo marca al arrancar; listar, ayuda y `supports` no deben crearlo.
- INV-2: comparar salidas y códigos del núcleo con y sin plugins, y que todo comando de commander y todo nombre que `supports` responde estén reservados.
- Manual: la demostración de «Acceptance» con tu repositorio privado.

## Risks and cross-layer
| Riesgo | Comprobación | Bloque |
|---|---|---|
| Un plugin tapa un comando del núcleo | prueba de nombres contra commander; RF-7.E2/E3 | B1 |
| Cambian las respuestas a rigorkit | `src/infrastructure/cli/supports.test.ts` y RF-17 | B4 |
| Quedan procesos o bloqueos colgados | RF-15.S1, RF-19.S1, RF-18.E1 | B2 |
| Instalación a medias | RF-2.F1, RF-19.E1 | B1, B3 |
| Git ejecuta algo del repositorio | RF-4.S1 | B3 |
| La carpeta actual cambia lo que Git descarga o lo que se ejecuta | pruebas con `url.insteadOf`, `GIT_DIR`, `PATH` relativo y `HOME` en un checkout (RF-4.S1, INV-1) | B1, B3 |
| Dos procesos recuperan a la vez un bloqueo huérfano | RF-18.E1 con dos procesos | B2 |
| Enlazar borra el código del usuario | RF-3 con construcción fallida | B4 |
| Un hijo que crea su propia sesión escapa a la parada del grupo | límite conocido, se documenta | B2 |
| Enlaces absolutos creados por la construcción se rompen | no se mueve la carpeta tras construir; RF-2.E2 | B1 |
