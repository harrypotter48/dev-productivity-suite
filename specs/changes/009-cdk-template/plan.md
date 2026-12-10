# Plan técnico — 009-cdk-template
## Contexto actual
- Un tipo de regla vive en cinco sitios, verificados leyendo el código: la entidad `Rule` en `src/domain/entities/CheckConfig.ts` (unión de `RuleBase`), el normalizador `switch (rule.type)` en `src/infrastructure/config/CheckConfigLoader.ts:580` (con sus defaults), el esquema `check.schema.json` (un bloque `if/then` por tipo con `additionalProperties: false`), el despachador `evaluateRule` en `src/domain/rules/index.ts` y la documentación estática `RULE_CATALOG` en `src/domain/rules/catalog.ts`.
- Las reglas reciben un `RuleContext` (`src/domain/rules/context.ts`) que se construye con `RuleContextPorts` (matcher, reader, parser, resolver, analyzer, compose). Los puertos son interfaces de dominio y sus adaptadores están en `src/infrastructure`. `run-check.ts` y `commands/check/check.ts` los cablean; `test-rules` usa puertos virtuales en memoria (`infrastructure/check/virtualPorts.ts`).
- Los presets integrados son datos (`src/infrastructure/presets/builtin.ts`, `BUILTIN_PRESETS`: `react`, `react-next`, `react-vite`) y se citan como `devbooster:<nombre>`.
- Un hallazgo se construye con `buildFinding(rule, { file, line, message, hint })` (`src/domain/rules/finding.ts`); los que no tienen línea usan `line` 1.
- `FileReader` está confinado a la raíz del repo, así que no sirve para leer una carpeta temporal fuera de él.
- Ninguna regla ejecuta hoy un proceso: esta es la primera. `discovery.test.ts:73` y `:81` fijan en 10 los tipos del catálogo; añadir el undécimo los rompe y exige un `test(amend)` (AMEND-009-A).
- El proyecto objetivo, `apexedge-infra`, tiene `cdk.json` con `app` = `npx ts-node ... bin/apexedge-infra.ts`, tres stacks de primer nivel (`ApexEdgeDevStack`, `ApexEdgePipelineStack`, `Mbv2DevStack`) y templates anidados (`*.nested.template.json`).

## Estructura por capa / módulo
| Capa / módulo | Cambio | RF cubiertos |
|---|---|---|
| `src/domain/ports/SynthRunner.ts` (nuevo) | Puerto: `synth({ root, command, timeoutMs }) → { ok: true, templates: StackTemplate[] } \| { ok: false, cause }` | RF-5, RF-6, RF-7 |
| `src/domain/entities/CheckConfig.ts` | `CdkTemplateRule` y su entrada en la unión `Rule` | RF-1 |
| `src/domain/rules/cdk-template/analyze.ts` (nuevo, dominio puro) | Recibe `StackTemplate[]` y la config y devuelve los hallazgos de IAM, administrador y tamaño; sin E/S | RF-8..RF-12 |
| `src/domain/rules/cdk-template/index.ts` (nuevo) | `evaluateCdkTemplate`: comprueba `cdk.json`, llama al puerto, convierte la causa de fallo en hallazgo bloqueante y delega en `analyze` | RF-5, RF-6 |
| `src/domain/rules/context.ts`, `rules/index.ts` | `synth?: SynthRunner` en los puertos y el `case "cdk-template"` | RF-5 |
| `src/domain/rules/catalog.ts` | Entrada del catálogo con claves y ejemplo | RF-4 |
| `src/infrastructure/config/CheckConfigLoader.ts`, `check.schema.json` | Normalización con defaults, validación de `allow` (con `reason`) y bloque del esquema | RF-1, RF-3 |
| `src/infrastructure/presets/builtin.ts` | Preset `cdk` con la regla `cdk-safety` | RF-2 |
| `src/infrastructure/synth/ProcessSynthRunner.ts` (nuevo) | Adaptador: carpeta temporal, comando con `--output`, límite de tiempo, lectura de los `*.template.json` y limpieza | RF-5, RF-6 |
| `src/application/queries/run-check.ts`, `commands/check/check.ts` | Cablear el adaptador en los puertos reales | RF-5 |
| `README.md` | Regla y preset en el catálogo, con la advertencia de ejecución | NFR |
| Tests: `src/domain/rules/cdk-template/cdk-template.test.ts` (B1), `src/infrastructure/config/CheckConfigLoader.cdk.test.ts` + `cli/commands/cdk-discovery.test.ts` (B2), `src/infrastructure/synth/ProcessSynthRunner.test.ts` + `src/application/queries/run-check.cdk.test.ts` (B3) | Un archivo por bloque; escenarios `RF-n.X` citados en el encabezado | todos |

## Modelo de datos
- `StackTemplate`: `{ stack: string; nested: boolean; template: { Resources?: Record<string, CfnResource> } }`. `stack` es el nombre del archivo sin `.template.json`; `nested` es verdadero si termina en `.nested`.
- `CdkTemplateRule extends RuleBase`: `{ type: "cdk-template"; synth?: string; timeout: number; stackWarn: number; stackBlock: number; allow: AllowEntry[] }`, con `AllowEntry = { action: string; resource: string; reason: string }`. En YAML las claves son `stack-warn` y `stack-block`; el cargador las mapea a camelCase.
- Defaults: `timeout` 180; `stack-warn` 400; `stack-block` 480; `allow` vacío; `synth` ausente significa `npx cdk synth --quiet`.
- Hallazgo: `file` = `cdk:<stack>` (no es un archivo del repo), `line` 1, mensaje con la ruta de construct (`Metadata["aws:cdk:path"]`) y el ID lógico; los fallos de ejecución usan `file` = `cdk.json`.

## Contratos / API
- Config: `type: cdk-template`, claves `synth`, `timeout`, `stack-warn`, `stack-block`, `allow` y las comunes. Cualquier otra clave es un error de configuración que la nombra (esquema `additionalProperties: false`). Una entrada de `allow` sin `action`, `resource` o `reason` es un error de configuración que nombra la regla y la entrada.
- Puerto `SynthRunner.synth`: el adaptador agrega `--output <carpeta temporal>` al comando; ejecuta con `cwd` = raíz del alcance; mata el proceso al agotar el tiempo; lee `*.template.json` de la salida (incluidos los anidados) y borra la carpeta al terminar; devuelve `{ ok: false, cause }` con la causa legible (código de salida y últimas líneas de la salida de error, tiempo agotado, comando no encontrado).
- Análisis IAM: solo valores literales. Se evalúan `AWS::IAM::Role` (`Policies[].PolicyDocument`), `AWS::IAM::Policy` y `AWS::IAM::ManagedPolicy` (`PolicyDocument`); `Statement` puede ser objeto o arreglo; `Action` y `Resource` pueden ser cadena o arreglo. Solo `Effect: Allow`. Una acción es comodín si es `*` o `servicio:*`; un recurso es comodín si es la cadena `*`. Los valores intrínsecos (`Fn::Join`, `Ref`) en `Action` o `Resource` no se evalúan.
- Excepciones: una entrada exime el par (acción, recurso). El hallazgo de acción comodín (RF-8) se omite si todos los pares de esa acción con los recursos de la sentencia están eximidos; el de recurso comodín (RF-9) lista las acciones no eximidas y se omite si no queda ninguna.
- Administrador: `ManagedPolicyArns` de un rol; cada elemento es una cadena o un `Fn::Join` cuyas partes literales concatenadas contienen `policy/AdministratorAccess`.
- Tamaño: cuenta las claves de `Resources` de cada template por separado.
- Orden: stack, ID lógico, mensaje (comparación estable) y la misma salida con el mismo template (INV-3).
- Salida de fallo: un `blocker` con la causa cuando el puerto devuelve `ok: false`, cuando `cdk.json` no está en los archivos del alcance o cuando falta el puerto; nunca éxito (INV-4).

## Decisiones técnicas (a aprobar con el plan)
1. El puerto es `SynthRunner` (sintetiza y devuelve plantillas) y no un ejecutor genérico de comandos: el dominio no debe leer la carpeta temporal, que queda fuera de la raíz confinada. Los tests usan un `SynthRunner` falso, que es lo que pide RF-7. La ejecución de procesos queda aislada en el adaptador.
2. `file` del hallazgo es `cdk:<stack>`: no hay un archivo del repo al que apuntar y la ruta de construct lleva al código.
3. `tests` (casos de `test-rules`) no aplica a `cdk-template`, porque `test-rules` corre en memoria sin sintetizar; `explain` lo dice y el cargador acepta la clave como en las demás reglas, pero `test-rules` informa que esta regla no se puede probar en memoria.
4. El nombre de la regla en el preset es `cdk-safety`, como en la spec 030 y el ejemplo del dueño.
5. La advertencia de seguridad de ejecutar el comando del proyecto va en el README y en `explain`; la regla solo ejecuta el comando que el propio proyecto declara.
6. AMEND-009-A: `discovery.test.ts` pasa de 10 a 11 tipos del catálogo; el dueño aprueba ese `test(amend)` antes de implementar.

## Riesgos y mitigaciones
- `cdk synth` ejecuta código del proyecto y puede tardar o pedir contexto de AWS: el límite de tiempo y el hallazgo bloqueante con la causa evitan un falso verde; confirmar con `apexedge-infra`.
- Matar el proceso: `ts-node` lanza procesos hijos; el adaptador usa un grupo de procesos y mata el grupo, con un test del caso de tiempo agotado.
- Comodines legítimos: excepciones con motivo; el análisis literal evita falsos positivos en valores intrínsecos, a costa de no verlos (fuera de alcance, lo revisa el agente).
- Cobertura: 54 escenarios de la spec, de los cuales 27 son filas `n/a`; los 27 restantes llevan tests.

## Estrategia de pruebas
| Bloque | Qué se prueba | Escenarios |
|---|---|---|
| B1 | `analyze` con templates en memoria: comodines de acción y de recurso, Allow y Deny, arreglos, excepciones, administrador, tamaño (399, 400, 480, anidados) y orden | RF-8.*, RF-9.*, RF-10.H1, RF-11.*, RF-12.*, RF-7.H1 |
| B2 | Cargador: claves y defaults, `allow` sin `reason`, clave desconocida; preset `devbooster:cdk`; `list rules` y `explain` con 11 tipos | RF-1.*, RF-2.H1, RF-3.F1, RF-4.H1 |
| B3 | Adaptador con un comando de verdad (un script que escribe templates), fallo, tiempo agotado y limpieza; `run-check` con un `SynthRunner` falso, sin `cdk.json` y sin puerto | RF-5.*, RF-6.* |
