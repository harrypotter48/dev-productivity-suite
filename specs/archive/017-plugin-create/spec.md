# Spec 017 — Crear y comprobar plugins: `plugin create` y `plugin test`
> Status: approved (dueño, 2027-01-02) · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: none — el dueño pide generar plugins propios; quedó fuera de la spec 016
Artifacts: spec+plan+tasks

## Context and goal
Hoy un plugin se escribe a mano y su contrato solo se comprueba al instalarlo. El objetivo es generar uno nuevo que ya cumpla el contrato de la spec 016 y comprobar cualquier plugin sin instalarlo.

## Users / actors
- El dueño, que crea y mantiene sus plugins en un monorepo privado.
- Los agentes, scripts y CI que comprueban un plugin.

## User stories
- H1: Como desarrollador quiero crear un plugin nuevo para no escribir el manifiesto, el protocolo y los tests a mano.
- H2: Como desarrollador quiero comprobar un plugin para saber que se podrá instalar, sin instalarlo.

## Acceptance
`devbooster plugin create demo --path plugins` crea `plugins/demo`; `devbooster plugin test plugins/demo` la aprueba sin tocarla; instalada, `devbooster demo <comando de ejemplo>` responde. Un plugin con un manifiesto no válido o una construcción que falla no se aprueba.

## Invariants
- INV-1: `plugin create` nunca sobrescribe ni borra archivos existentes.
- INV-2: `plugin test` no modifica la carpeta comprobada ni los plugins instalados.
- INV-3: `plugin create` y `plugin test` nunca ejecutan un comando de un plugin.

## Functional requirements (EARS)
### Crear (H1)
- RF-1: WHEN el usuario ejecuta `devbooster plugin create <nombre> --path <carpeta>`, THE SYSTEM SHALL crear el plugin en `<carpeta>/<nombre>`, con los nombres de carpeta que falten, y decir dónde quedó y los siguientes pasos.
- RF-2: IF falta el nombre o `--path`, THEN THE SYSTEM SHALL no crear nada y terminar con código 2.
- RF-3: IF el nombre no cumple el formato de la spec 016 (RF-1), es del núcleo o está reservado (RF-7), THEN THE SYSTEM SHALL no crear nada y decir por qué.
- RF-4: IF `<carpeta>/<nombre>` existe y no es una carpeta vacía, o no se puede escribir, THEN THE SYSTEM SHALL dejar lo que había y decir por qué.
- RF-5: THE SYSTEM SHALL generar un plugin en TypeScript con manifiesto, construcción declarada, un comando de ejemplo que responde según el protocolo y un test de ese comando.
- RF-6: THE SYSTEM SHALL crear solo archivos, sin instalar dependencias, construir ni instalar el plugin.

### Comprobar (H2)
- RF-7: WHEN el usuario ejecuta `devbooster plugin test <carpeta>` y el plugin cumple, THE SYSTEM SHALL construirlo como al instalar desde carpeta (spec 016, RF-2), decir que cumple y terminar con 0.
- RF-8: IF el manifiesto falta o no es válido, THEN THE SYSTEM SHALL decir qué está mal y terminar con 2 sin construir.
- RF-9: IF la construcción falla, o después de ella la entrada declarada falta o queda fuera del plugin, THEN THE SYSTEM SHALL decir la causa y terminar con 1.
- RF-10: IF la construcción supera 10 minutos o el usuario la interrumpe, THEN THE SYSTEM SHALL detenerla con los procesos que lanzó y terminar con 1 en el primer caso y con 128 más la señal en el segundo.

## Non-functional requirements
- Los códigos son 0 correcto, 1 no se pudo crear o el plugin no cumple, 2 uso, nombre o manifiesto no válido.
- Los comandos e invariantes de la spec 016 no cambian.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | `plugins/` existe | `create demo --path plugins` | se crea `plugins/demo` y se dicen los pasos |
| RF-1.E1 | edge | `a/b` no existe | `create demo --path a/b` | se crea `a/b/demo` |
| RF-1.F1 | failure | `--path` es un archivo | crear | error; el archivo no cambia |
| RF-1.S1 | security | nombre `../x` | crear | se rechaza y nada se crea fuera de `--path` |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | nombre y `--path` | crear | termina con 0 |
| RF-2.E1 | edge | `--path` vacío | crear | código 2 |
| RF-2.F1 | failure | sin `--path` | crear | código 2 y nada creado |
| RF-2.S | security | n/a — la falta de un argumento no cruza ninguna frontera de confianza | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | nombre `mi-plugin-2` | crear | se crea |
| RF-3.E1 | edge | nombre `verify-x` o `help` | crear | código 2 |
| RF-3.F1 | failure | nombre `Demo` | crear | código 2 con el formato admitido |
| RF-3.S1 | security | nombre `check` | crear | se rechaza: es del núcleo |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | `plugins/demo` existe y está vacía | crear | se rellena |
| RF-4.E1 | edge | `plugins/demo` solo tiene un archivo oculto | crear | se rechaza sin cambios |
| RF-4.F1 | failure | `--path` sin permiso de escritura | crear | código 1; no queda nada a medias |
| RF-4.S1 | security | `plugins/demo` es un enlace a otra carpeta | crear | se rechaza; el destino del enlace no cambia |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | plugin recién creado | `plugin test`, instalar y ejecutar el ejemplo | cumple y responde |
| RF-5.E1 | edge | plugin recién creado fuera de un repositorio | `plugin test` | cumple |
| RF-5.F1 | failure | el comando de ejemplo se rompe | correr el test del plugin | falla |
| RF-5.S1 | security | el comando de ejemplo recibe argumentos con metacaracteres de shell | ejecutar | los devuelve como texto, sin interpretarlos |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | crear | revisar el resultado | no hay dependencias ni construcción, ni aparece en `plugin list` |
| RF-6.E1 | edge | sin red | crear | funciona igual |
| RF-6.F | failure | n/a — no hacer algo no tiene un fallo propio; los de creación están en RF-4 | | |
| RF-6.S1 | security | el proyecto actual tiene scripts de instalación | crear | no se ejecuta ninguno |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | plugin válido | `plugin test` | cumple, código 0 y la carpeta no cambia |
| RF-7.E1 | edge | plugin de un monorepo que usa un paquete compartido | `plugin test` | cumple |
| RF-7.F1 | failure | la carpeta no existe | `plugin test` | código 2 con la ruta |
| RF-7.S1 | security | el comando del plugin deja un archivo marca | `plugin test` | la marca no aparece |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | manifiesto válido | `plugin test` | pasa a construir |
| RF-8.E1 | edge | manifiesto que pide otro protocolo | `plugin test` | código 2 con los admitidos |
| RF-8.F1 | failure | sin manifiesto | `plugin test` | código 2 |
| RF-8.S1 | security | manifiesto no válido con construcción declarada | `plugin test` | la construcción no corre |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | la construcción genera la entrada | `plugin test` | código 0 |
| RF-9.E1 | edge | la construcción termina bien y no genera la entrada | `plugin test` | código 1 con la causa |
| RF-9.F1 | failure | la construcción falla | `plugin test` | código 1 con su salida |
| RF-9.S1 | security | la entrada construida es un enlace que sale del plugin | `plugin test` | código 1 |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | construcción dentro del límite | `plugin test` | termina normal |
| RF-10.E1 | edge | construcción que supera el límite | `plugin test` | código 1 y sin procesos vivos |
| RF-10.F1 | failure | Ctrl+C durante la construcción | interrumpir | código 130; carpeta e instalados sin cambios |
| RF-10.S1 | security | la construcción deja un proceso hijo | detener | el hijo también muere |

## Out of scope
- Ejecutar los comandos o los tests del plugin desde `plugin test`.
- Instalar dependencias, construir, instalar o enlazar desde `plugin create`.
- Otros lenguajes o plantillas para elegir.
- Publicar o etiquetar versiones.
- Sacar `brain` a un plugin: 018.

## Completion criteria
- Todos los escenarios probados y en verde.
- Demostración manual del flujo de «Acceptance»: crear, comprobar, instalar y ejecutar.
- Regresión: la spec 016 sigue en verde.

## Questions and answers
1. ¿Nombre del comando? → `devbooster plugin create`, sin flag de destino (dueño).
2. ¿Dónde crea? → `--path` obligatorio; es la carpeta contenedora (dueño).
3. ¿Lenguaje? → TypeScript, con build y tests (dueño).
4. ¿Cómo se comprueba el contrato? → `devbooster plugin test <carpeta>`, para cualquier plugin (dueño).
5. ¿Hasta dónde comprueba? → Manifiesto y construcción, sin ejecutar comandos (dueño).
6. ¿Qué deja `create`? → Solo los archivos (dueño).
7. Supuestos aceptados (dueño): destino con contenido falla sin tocarlo y las carpetas que falten se crean; mismas reglas de nombre que al instalar; un comando de ejemplo con test; `plugin test` construye sin modificar la carpeta, con 10 minutos de límite y sin correr los tests del plugin; códigos 0, 1 y 2.

## Delivery evidence
- 2027-01-02, local (macOS): `yarn test src` 101 suites en verde y 1 omitida (1373 tests, 5 omitidos, 4 todo); build, lint, trace, tests congelados y 40 escenarios en verde.
- Revisión independiente: QA (3 medios, 6 bajos) y arquitectura (2 medios, de código del cambio 016). Corregidos con test M1, L1–L4 y los huecos de M2, M3 y L6; las correcciones no se volvieron a revisar.
- Sin corregir: un plugin creado dentro de una carpeta ignorada por Git no se puede construir (código de 016).
- Aceptado por el dueño (2027-01-02). La demostración con el `npm` real, también en un monorepo con workspaces, queda diferida a la migración de `brain` (018).

## Clarification — 017-plugin-create, round 1 (2027-01-02) · Verdict: ready for plan
Revisión propia, sin revisor independiente.
1. Ambiguities: ninguna alta o media abierta.
2. Conflicting requirements: ninguno.
3. Missing test scenarios: ninguno; RF-2.S y RF-6.F justificados n/a.
4. Conflicts with the constitution: ninguno; RF-4 respeta el principio 7.
