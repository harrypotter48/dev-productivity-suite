# Spec 009 — Regla `cdk-template`: seguridad mecánica de una app CDK
> Status: approved · Tier: story · DoD: critical · Owner repo: dev-productivity-suite · Affected repos: rigorkit
> Origin: HU-9 — el dueño despliega `apexedge-infra` (CDK, lambdas, IAM) con un pipeline que aplica cada push a `dev` y hoy no revisa nada antes; el lane `infra-cdk` de rigorkit (spec 030) necesita que lo mecánico lo haga un script de DevBooster y que el agente solo juzgue lo demás.
Artifacts: spec+plan+tasks

## Context and goal
`devbooster check` aplica reglas deterministas sobre archivos. Un cambio de IAM mal hecho en CDK no se ve en el código: se ve en el template de CloudFormation que el CDK genera. El objetivo es una regla más del catálogo, `cdk-template`, que sintetiza la app CDK del proyecto, lee los templates resultantes y reporta como `blocker` los permisos con comodín, los roles administrador y los stacks al borde del límite de recursos, y como `warn` los stacks que se acercan. Es la fase 1 (solo chequeos absolutos, sin estado anterior); los chequeos diferenciales (permiso ampliado, recurso eliminado) quedan para una fase posterior. Cuando la regla no puede correr, lo dice y nunca da éxito.

## Users / actors
- El dueño, que cambia lambdas e IAM en `apexedge-infra` y teme sobre todo a IAM.
- El agente y los hooks de rigorkit, que ya llaman a `devbooster check` al final de cada turno y antes de un commit.
- Quien escribe `.devbooster/config.yaml` de un proyecto CDK.

## User stories
- H1: Como dueño quiero que `devbooster check` bloquee un permiso IAM con comodín o un rol administrador antes de que el push lo despliegue.
- H2: Como dueño quiero un aviso cuando un stack se acerca al límite de recursos y un bloqueo cuando está al borde.
- H3: Como dueño quiero declarar excepciones explícitas y con motivo para los comodines que AWS exige, sin apagar la regla.
- H4: Como dueño quiero que si el chequeo no pudo correr, el resultado lo diga con la causa y no parezca verde.
- H5: Como dueño quiero que cada hallazgo me lleve al código CDK que lo produjo.
- H6: Como dueño quiero activar todo con una línea (`extends: devbooster:cdk`).

## Acceptance
Con `cdk-template` activa, `devbooster check` sintetiza la app, bloquea `*` o `servicio:*` en acciones y `*` en recursos de permisos de IAM salvo excepciones con motivo, bloquea los roles administrador, avisa desde 400 recursos por stack y bloquea desde 480; cada hallazgo nombra stack, ID lógico y ruta de construct; si el synth falla, se agota el tiempo o no hay app CDK, el resultado es un hallazgo bloqueante que explica la causa; el preset `devbooster:cdk` trae los valores por defecto; `apexedge-infra` lo usa y el resultado se entiende.

## Invariants
- INV-1: Sin la regla `cdk-template` en la configuración, `check` produce la misma salida y el mismo código de salida que antes.
- INV-2: Los únicos códigos de salida de `check` siguen siendo 0, 1 y 2.
- INV-3: La regla es determinista: el mismo template produce los mismos hallazgos y en el mismo orden.
- INV-4: La regla nunca da éxito si no pudo analizar: sintetizar sin éxito, tiempo agotado o ausencia de app CDK es un hallazgo bloqueante con la causa.
- INV-5: DevBooster no usa red ni credenciales de AWS por sí mismo; solo ejecuta el comando de síntesis del proyecto.
- INV-6: La síntesis escribe en una carpeta temporal y no modifica `cdk.out/` ni archivos rastreados por Git.
- INV-7: Una excepción de comodín sin `reason` es un error de configuración, nunca un permiso silencioso.
- INV-8: Ningún test congelado cambia sin un `test(amend)` aprobado por el dueño.

## Functional requirements (EARS)
### La regla y su configuración (H3, H6)
- RF-1: THE SYSTEM SHALL ofrecer el tipo de regla `cdk-template`, con las claves `synth` (comando opcional), `timeout` (segundos), `stack-warn`, `stack-block` y `allow` (lista de excepciones), además de las claves comunes de toda regla.
- RF-2: THE SYSTEM SHALL ofrecer el preset `devbooster:cdk` que declara la regla con `stack-warn: 400`, `stack-block: 480` y un `timeout` por defecto.
- RF-3: IF una entrada de `allow` no tiene `reason`, THEN THE SYSTEM SHALL fallar con un error de configuración que nombra la regla y la entrada.
- RF-4: THE SYSTEM SHALL mostrar el tipo en `devbooster list rules` y su detalle en `devbooster explain cdk-template`.
### La síntesis (H4)
- RF-5: WHEN la regla corre, THE SYSTEM SHALL sintetizar la app CDK del proyecto con el comando de `synth` (por defecto `npx cdk synth --quiet` leyendo `cdk.json`) en una carpeta de salida temporal, con el límite de tiempo de `timeout`.
- RF-6: IF el comando falla, se agota el tiempo o el proyecto no tiene `cdk.json`, THEN THE SYSTEM SHALL emitir un hallazgo bloqueante de la regla con la causa y SHALL NOT dar éxito.
- RF-7: THE SYSTEM SHALL ejecutar el comando a través de un puerto de ejecución de comandos, de modo que los tests usen un ejecutor falso.
### Los chequeos absolutos (H1, H2)
- RF-8: WHEN un permiso con efecto Allow en un rol, política o política administrada de IAM tiene una acción `*` o `servicio:*`, THE SYSTEM SHALL emitir un `blocker`, salvo que una entrada de `allow` lo exceptúe.
- RF-9: WHEN un permiso con efecto Allow tiene un recurso `*`, THE SYSTEM SHALL emitir un `blocker`, salvo que una entrada de `allow` con esa acción y ese recurso lo exceptúe.
- RF-10: WHEN un rol tiene la política administrada `AdministratorAccess`, THE SYSTEM SHALL emitir un `blocker`.
- RF-11: WHEN un stack, o un stack anidado, tiene `stack-warn` recursos o más y menos de `stack-block`, THE SYSTEM SHALL emitir un `warn`; WHEN tiene `stack-block` o más, THE SYSTEM SHALL emitir un `blocker`. Cada stack se cuenta por separado.
### El reporte (H5)
- RF-12: THE SYSTEM SHALL nombrar en cada hallazgo el stack, el ID lógico del recurso y su ruta de construct (`aws:cdk:path`) cuando exista, usar `line` 1, y ordenar los hallazgos de forma estable.

## Non-functional requirements
- El tiempo de la regla es el del synth del proyecto más una lectura de JSON; el `timeout` por defecto es de 180 segundos.
- La regla sigue la arquitectura hexagonal: el análisis del template es dominio puro, la ejecución de comandos es un adaptador.
- El README documenta la regla y el preset en inglés, como el resto del catálogo.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | una config con `type: cdk-template` y todas sus claves | cargar | la regla es válida |
| RF-1.F1 | failure | una clave desconocida en la regla | cargar | error de configuración que nombra la clave |
| RF-1.E | n/a — sin caso límite propio: lo cubren los otros escenarios | | | |
| RF-1.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | `extends: devbooster:cdk` | `config` | la regla trae 400 y 480 |
| RF-2.E | n/a — sin caso límite propio: lo cubren los otros escenarios | | | |
| RF-2.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-2.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.F1 | failure | una entrada `allow` sin `reason` | cargar | error de configuración que nombra la regla y la entrada |
| RF-3.H | n/a — cubierto por los demás escenarios del requisito | | | |
| RF-3.E | n/a — sin caso límite propio: lo cubren los otros escenarios | | | |
| RF-3.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | el catálogo | `list rules` y `explain cdk-template` | el tipo aparece con sus claves y un ejemplo |
| RF-4.E | n/a — sin caso límite propio: lo cubren los otros escenarios | | | |
| RF-4.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-4.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | un ejecutor falso que devuelve un template | correr la regla | se invocó el comando de `synth` con salida temporal y el límite de tiempo |
| RF-5.E1 | edge | un `synth` configurado | correr | se usa ese comando en lugar del de por defecto |
| RF-5.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-5.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | un ejecutor que falla | correr | un `blocker` con la causa, y no éxito |
| RF-6.E1 | edge | un ejecutor que supera el tiempo | correr | un `blocker` que dice que se agotó el tiempo |
| RF-6.F1 | failure | un proyecto sin `cdk.json` | correr | un `blocker` que dice que no hay app CDK |
| RF-6.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | el análisis del dominio | probarlo con un template en memoria | no requiere ejecutar ningún comando |
| RF-7.E | n/a — sin caso límite propio: lo cubren los otros escenarios | | | |
| RF-7.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-7.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | un rol con acción `s3:*` | correr | un `blocker` que nombra stack, ID lógico y ruta |
| RF-8.E1 | edge | una acción `*` | correr | un `blocker` |
| RF-8.E2 | edge | una acción `s3:GetObject` y recurso concreto | correr | sin hallazgos |
| RF-8.E3 | edge | efecto Deny con `*` | correr | sin hallazgos |
| RF-8.F1 | failure | la acción en el template es un arreglo con una acción `*` entre otras | correr | un `blocker` |
| RF-8.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | un recurso `*` con acción `s3:GetObject` | correr | un `blocker` |
| RF-9.E1 | edge | una excepción `xray:PutTraceSegments` / `*` con `reason` y ese permiso | correr | sin hallazgos |
| RF-9.E2 | edge | la misma excepción y el permiso `s3:GetObject` con recurso `*` | correr | un `blocker` |
| RF-9.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-9.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | un rol con `AdministratorAccess` | correr | un `blocker` |
| RF-10.E | n/a — sin caso límite propio: lo cubren los otros escenarios | | | |
| RF-10.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-10.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | un stack de 400 recursos | correr | un `warn` |
| RF-11.E1 | edge | un stack de 399 recursos | correr | sin hallazgos |
| RF-11.E2 | edge | un stack de 480 recursos | correr | un `blocker` |
| RF-11.E3 | edge | un stack y un anidado de 300 cada uno | correr | sin hallazgos, se cuentan por separado |
| RF-11.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-11.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | un recurso con `aws:cdk:path` | hallazgo | el mensaje incluye la ruta de construct y `line` es 1 |
| RF-12.E1 | edge | un recurso sin `aws:cdk:path` | hallazgo | el mensaje incluye stack e ID lógico |
| RF-12.E2 | edge | dos stacks con hallazgos | correr dos veces | el orden es el mismo |

| RF-12.F | n/a — sin camino de fallo propio: lo cubren los otros escenarios | | | |
| RF-12.S | n/a — configuración y análisis locales de la herramienta; la regla es en sí el control de seguridad y no recibe entrada externa | | | |
## Out of scope
- Los chequeos diferenciales: permiso ampliado y recurso eliminado o con tipo cambiado (fase 2, con `--base`).
- Los avisos de lambdas (memoria, timeout, concurrencia) y de recursos nuevos.
- Comodines de prefijo como `s3:Get*`, y las políticas de recurso fuera de las de IAM (buckets, colas).
- `cdk diff` contra la cuenta real, que requiere credenciales.
- Otras herramientas de infraestructura distintas de CDK.

## Completion criteria
Tests de la regla, del preset y del reporte pasan con un ejecutor falso; una síntesis real de `apexedge-infra` produce un resultado entendible; la versión se libera como mínima superior a 1.1.0 (release-please) antes de que rigorkit suba su mínimo; aceptación del dueño.

## Questions and answers
1. ¿Qué cambias y qué te da miedo? → Lambdas e IAM; IAM más, y la configuración de lambdas y de cada recurso (dueño, 2026-12-09).
2. ¿Cómo despliegas y qué revisas hoy? → El pipeline se despliega una vez y luego cada push lo ejecuta, solo en `dev`; `production` vendrá; hoy no se revisa nada (dueño, 2026-12-09).
3. ¿Qué bloquea y qué avisa? → Bloquea `*`, roles administrador y recursos eliminados; avisa memoria, timeout, concurrencia y recursos nuevos; también el tamaño de los stacks (dueño, 2026-12-09). Esta fase cubre solo los absolutos.
4. ¿Tamaño de stacks? → Avisa a 400 y bloquea a 480 (dueño, 2026-12-09).
5. ¿Con qué estado anterior se compara? → Con ninguno: fase 1 solo con chequeos absolutos, sin baseline ni git (dueño, 2026-12-09).
6. ¿Cómo se obtiene el template? → DevBooster ejecuta él mismo `cdk synth`, como una regla más de `check` (dueño, 2026-12-09).
7. ¿Forma de la regla? → `type: cdk-template` con `synth`, `timeout`, `stack-warn`, `stack-block`, y el preset `devbooster:cdk` (dueño, 2026-12-09).
8. ¿Comodines legítimos? → Bloquean salvo excepciones explícitas con `reason` obligatorio; un prefijo como `s3:Get*` queda fuera (dueño, 2026-12-09).
9. ¿Formato del reporte? → Cada stack y anidado por separado; stack, ID lógico y ruta de construct; `line` 1 (dueño, 2026-12-09).
10. Supuestos del agente, a confirmar al aprobar: la falla del synth es un `blocker` y no un error de ejecución; el `timeout` por defecto es de 180 s; el comando por defecto es `npx cdk synth --quiet`; el efecto Deny nunca se reporta; las políticas evaluadas son rol (políticas en línea), política y política administrada de IAM; esta versión es un cambio menor que sube la versión mínima a 1.2.0.

## Open questions
- Si `cdk synth` puede necesitar credenciales (búsquedas de contexto de la app), el resultado es "no pudo correr" y no se oculta; confirmar con `apexedge-infra` en la prueba real.

## Delivery evidence
- Base `665a45c` (docs: plan and tasks); test(red) `8353b8f` (4 files, hashes in `freeze.md`); freeze `661e823`; test(amend) `5ea8de2` (AMEND-009-A: the catalog lists eleven rule types). Implementation `7c4bce1`; trace citations and README follow. `check-frozen-tests --base 665a45c --red 8353b8f`: PASS.
- Scoped suites run by the agent under the owner's delegation: `src/domain` 49 pass, `src/application` 222 pass, `src/infrastructure` 290 pass, `src/__tests__` 46 pass and 4 todo. The 29 new tests: analysis 18, config/preset/catalog 6, synthesis adapter 5, run-check 6 (the 6 of config count apart). `check-scenarios --strict --tests src`: 54 scenarios, PASS. `check-branch-trace --base 665a45c`: PASS.
- A decision under the delegation, to confirm at acceptance: the adapter passes `env: process.env` explicitly to the child process so the project's synth command sees the environment of the run (and the tests, which set variables inside Jest's sandbox, see theirs); `stack-warn` greater than `stack-block` is a configuration error; the README documents the rule and states that the project's synth command is executed.
- Not done: the real run in `apexedge-infra` (T11: needs `yarn build`, run by the owner) and its open question about AWS credentials during the synthesis; the full `yarn test`, `yarn lint` and `yarn build` (T13); independent `sdd-reviewer` review; the release (release-please, version 1.2.0) and the minimum version in rigorkit.
