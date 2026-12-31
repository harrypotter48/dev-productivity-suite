# Panel: qué añadir a DevBooster y rigorkit (2026-12-29)

12 expertos propusieron, un escéptico verificó contra el código y otro puntuó. Quedan 29 ideas.
Es un brainstorming: nada está aprobado ni especificado. El repo es público, así que no subas esta carpeta sin revisarla.

## Conclusión

La ventaja no está en tener más comandos. Está en cerrar un ciclo que casi nadie tiene:

1. **Medir** tus propias sesiones y decidir con datos qué script toca.
2. **Automatizar** lo mecánico.
3. **Probar** con un recibo que algo pasó, en vez de que el modelo lo diga.
4. **Convertir** cada lección en una regla que se revisa sola y no gasta tokens.

Una corrección a la premisa: recortar salidas ayuda, pero no es la mayor palanca. Lo caro es el contexto grande reenviado en cada petición. Se gana más con menos turnos y contexto más pequeño.

## Datos

Comprobados por mí sobre tus registros locales (incluyen en parte esta sesión):

- 2713 M de tokens de caché leída; el 54 % en peticiones con más de 200k de contexto.
- Primer contexto mediano: 68k en una sesión, 18k en un subagente.
- Devuelto a los agentes: Bash 23,4 M de caracteres y `Read` 17 M. Dentro de Bash, `cat` 8,1 M, `sed` 4,5 M y `grep` 2,3 M.
- Releer el mismo rango es solo el 4 %.
- `.devbooster` está en 3 de 26 carpetas personales y en 0 de 27 de trabajo.

Estimado por el escéptico con tarifas de lista, sin verificar: caché leída 62 %, escrita 21 %, salida 17 %. Todas las salidas de herramientas juntas rondan el 14 % del gasto.

## Qué haría, en orden

Regla del escéptico, que comparto: máximo 3 comandos nuevos a la vez y retirar lo que no se use.

### 0. Arreglar lo roto

| Qué | Por qué |
|---|---|
| `code context` sin `rg` | Comprobado: con la 2.0.0 sale con 127, y `supports` dice que funciona. El hook de rigorkit manda a los agentes ahí. |
| `check` ejecuta `synth` sin permiso | Riesgo alto ya conocido, de la spec de CDK. |
| Una sola copia de cada script | `code-context`, `git-compact` y los resumidores viven en los dos repos. Lo señalaron varios expertos. **Decisión tuya**: toca la independencia de rigorkit respecto a DevBooster. |

### 1. Base (hacer primero)

| Idea | Qué te da | Tamaño | Cómo saber si sirvió |
|---|---|---|---|
| `devbooster usage` | Coste por turno, fallos por script, adopción, scripts improvisados que se repiten | S | Reproduce las cifras de arriba y guarda un agregado semanal |
| Recibos y cola en `run` | `run` guarda resultado y huella del código; varios agentes no bloquean la PC | M | Menos ejecuciones repetidas y cero verdes caducados |
| Aviso de contexto grande | Antes de construir el relevo automático, solo avisar y limpiar a mano | S | Contexto mediano por petición en una semana |

### 2. El salto (probar antes de construir)

| Idea | Qué te da | Tamaño | Prueba previa |
|---|---|---|---|
| Leer por símbolo o sección | `outline` y `read archivo#símbolo` o `spec.md#RF-3`, con tope. La propusieron 5 expertos | M | 10 tareas con y sin él |
| Hook que recorta salidas grandes | Responde con el índice y el rango a pedir | M | Primero solo registrar qué se habría recortado |
| Encargo armado para el revisor | Un solo archivo con requisitos, diff, consumidores y tests. La propusieron 5 | L | Peticiones por revisor con y sin él |
| `devbooster adopt` | Poner un repo existente en DevBooster en un comando, con reglas en aviso | M | Minutos por repo y repos adoptados en 30 días |

### 3. Después

- **Cierre y PR mecánicos.** Para cerrar la 013 escribí a mano un script de archivo; eso debería ser un comando.
- **Siguiente paso del SDD calculado** en vez de escrito a mano en `tasks.md`.
- **De lección a regla:** cada learning declara qué la vigila (regla, test o manual).
- **Frontera client/server y código compartido** como reglas de `check`.

## Lo que no haría

| Idea | Motivo |
|---|---|
| Catálogo de piezas de todos tus repos | Grande, el índice envejece y no está medido cuánto rehaces. Cerca del gestor propio que ya descartaste |
| `run` sin configuración | Choca con la regla de ejecutar solo lo declarado |
| Contrato de API, cableado de infraestructura, codemod de carpetas, mutación, compuerta de dependencias | Caras de mantener para una persona o ya las hace otra herramienta |

## Lo que nadie midió

- Cuánto escribe el modelo y cuánto pesan las capturas del navegador.
- Qué modelo usa cada subagente.
- Calidad: retrabajo y defectos. Ahorrar tokens con peores resultados no es ganar.

La línea base está en [medidas.md](medidas.md) y el script que la saca en [measure.py](measure.py). Los registros pueden borrarse, por eso la guardo.

## Las 29 ideas

Puntuación de 1 a 5: impacto / ahorro / diferencial. El veredicto es del escéptico.

| Idea | Estado | Tamaño | Puntos | Veredicto | Motivo |
|---|---|---|---|---|---|
| **Autotest de helpers y arreglo de code context** (V01): Arreglar primero: code context falla sin binario rg. Debe caer a git grep. supports debe probar que el helper corre, no solo que el archivo existe. selftest en CI (ubuntu y macos) y en doctor. El hook no recomienda un helper roto. | existe en parte | S | 5/2/1 | hacer primero | Reproducido hoy: el hook bloqueó grep -r, mandó a code-context y este falló sin rg. Cuesta turnos y confianza. medidas.md: 7 errores en 41 usos. El '79 de 93' no está allí. |
| **devbooster usage: medir el gasto y decidir el próximo script** (V02): Lee los JSONL locales, solo nombres, tamaños y campos de uso. Da coste por turno, fallos y denegaciones por helper, adopción, scripts improvisados repetidos y antes/después por versión. Nunca imprime contenido. Sirve para validar las demás ideas. | nueva | S | 4/1/4 | hacer primero | Sin esto nada se prueba. Debe pesar por precio, contar peticiones y lo que escribe el modelo, y guardar la línea base. 2968M, 17.027 y 56% no están en medidas.md (suma listada: 2683M). |
| **Recibos de evidencia y cola global de run** (V08): run guarda tarea, args, hash del árbol con no rastreados, exit, conteos y log. evidence: vigente, caducado o falta. Mismo árbol verde: reutiliza, con --fresh para forzar. Semáforo por máquina para varios agentes. Sin recibo = pending. | existe en parte | M | 4/2/4 | hacer primero | La cola resuelve un dolor conocido (la PC se bloquea) y es barata. El recibo por hash evita afirmar verdes falsos. Reutilizar verde es riesgoso con entorno o tests inestables. |
| **devbooster pack/brief: el encargo de cada subagente en una llamada** (V07): pack --change id --role build\|review: RF y escenarios literales, bloque, diff desde base, consumidores, tests y huecos, con tope y declarando lo omitido. brief (sin config): stack, comandos, mapa y puntos de entrada. rigorkit pasa la ruta, no el chat. | existe en parte | L | 4/3/3 | hacer despues | El ahorro real son turnos menos en 250 o más subagentes. Es L. Empezar solo por el paquete de review y sin brief. 269 no sale de medidas.md: los 14 proyectos listados suman 253. |
| **devbooster trace: RF → escenario → test → código → resultado** (V09): Imprime solo el bloque del RF, el test con línea, los símbolos que lo citan, el resultado real (reporte JSON/JUnit) y los huecos. --red distingue fallo de aserción de fallo estructural. Citado no significa probado. | existe en parte | M | 3/2/3 | hacer despues | check-scenarios ya cubre la mitad. Lo nuevo es cruzar con resultados reales. Depende de los reportes JSON de V10. specs y tests leídos: cifras correctas. |
| **devbooster brain for y desvío de lecturas a mano del vault** (V13): brain for --changed: cruza extensiones y dependencias con tags y 'Cuándo aplica'; máximo 5 líneas o nada. brain find suma specs/learnings de los repos registrados y brain pending lista lo no promovido. El hook desvía cat/grep sobre el vault. | existe en parte | M | 2/1/2 | hacer despues | 168k car. en 34 lecturas: ahorro nulo. Vale solo para no repetir bugs. Hacer brain for mínimo sobre lo que ya existe; sin find multi-repo. |
| **De lección a regla: cada learning declara qué la vigila** (V14): Frontmatter control: rule:<id>, test:<ruta> o manual. brain control lista lecciones sin control y controles rotos; --draft genera la regla con un caso que pasa y otro que falla. Nacen en warn. El modelo solo decide si es mecanizable. | existe en parte | M | 3/2/4 | hacer despues | Convierte experiencia en control que no gasta tokens. Buen diferencial. Empezar con el campo control y el listado; el generador --draft sobra al inicio. |
| **devbooster adopt y fleet: cualquier repo listo en un comando** (V15): adopt propone preset, run y reglas en warn con reason y conteo; escribe solo con --write. fleet tabula repos, deuda y orden de adopción, sin ejecutar synth. Congelar deuda con baseline reabre algo diferido en 005. | existe en parte | M | 4/2/3 | hacer despues | 0 de 27 repos de trabajo tienen .devbooster: sin adopción, lo demás no llega. Solo adopt; fleet es un adorno con repos.md. No reabrir baseline. |
| **devbooster sdd next y sdd lint** (V18): next: departamento, gate pendiente, tarea, rangos a leer y aprobación vigente o caducada por hash (approve solo el dueño). lint: EARS, IDs huérfanos, RF sin bloque y --since-clarify con solo los RF cambiados. La semántica sigue en el modelo. | existe en parte | M | 3/2/3 | hacer despues | Los 607 accesos a specs justifican next. Los 5k por ronda son hipótesis. Aprobación por hash sí; lint EARS completo puede crecer sin fin. |
| **Cierre y PR mecánicos: sdd close y pr prepare** (V19): close: mueve a archive, marca HU, integra RF por ID, reserva HW y deja el borrador del commit. pr prepare: cuerpo del PR desde commits, RF, tests congelados, check --base y recibos. El modelo escribe el porqué. Sin commit, push ni merge. | existe en parte | M | 3/3/3 | hacer despues | Hay prueba directa: en el scratchpad de esta sesión el modelo escribió scripts Python para archivar y editar specs. Salida cara y repetible. Empezar solo por close. |
| **Reglas de ubicación y frontera client/server en check** (V20): shared-usage/placement: usado por 2+ va a shared; uso único, dentro del padre. client-boundary: desde 'use client' no se llega a servidor ni env privada. 'use client' prohibido en page/layout. El revisor ve solo lo ambiguo. | existe en parte | M | 3/1/3 | hacer despues | Barato sobre el motor de check y ya previsto en una decisión. Es calidad, no tokens. Empezar por client-boundary o shared-usage, en warn. |
| **Release precompilado, CI en una línea y ci why** (V25): El release adjunta tgz con sha256; rigorkit lo verifica y deja la compilación de respaldo. ci init genera un workflow con la versión fijada. ci why resume el log fallido con el resumidor de run. Sin npm. | existe en parte | M | 3/1/1 | hacer despues | Adjuntar tgz con sha256 es barato y mejora la instalación. ci init y ci why sobran: ahorro sin medir y más superficie. |
| **Ejecución segura: trust y entorno limpio en run** (V26): trust: hashea run, synth, hooks y configs de agentes; lo cambiado no se ejecuta sin aprobación humana. run pasa solo variables declaradas y enmascara secretos en la salida. No es un sandbox. | existe en parte | M | 3/1/2 | hacer despues | Es riesgo, no ahorro. Cerrar antes el pendiente de synth. Entorno declarado puede romper tareas y pide enmienda de 009 y 010. |
| **devbooster read/outline: leer por símbolo o sección, con presupuesto** (V03): outline de archivo o carpeta (firmas y rangos). read a.ts#símbolo o spec.md#RF-3, varios a la vez, con tope y cursor. Usa el AST de typescript. Confinado al repo, enmascara secretos, permiso único de solo lectura. TS/JS y Markdown primero. | nueva | M | 3/2/2 | probar antes | 13,9M car. es real. Pero ahorrar la mitad sería cerca del 2% del gasto (ratios de lista, sin verificar). Read ya admite rangos. Solo TS y Markdown. Riesgo de que no se use. |
| **Hook que vigila también Read/cat y recorta salidas grandes** (V04): PreToolUse también en Read y en cat/sed de código grande: responde con outline y el rango a pedir. PostToolUse (updatedToolOutput) deja cabeza, cola e índice y guarda el original. No reescribe comandos. La lógica de recorte vive en DevBooster. | existe en parte | M | 3/3/3 | probar antes | 455 Read y 416 cat/sed de más de 10k: cifras correctas. Es lo que fuerza la adopción. Pero todas las salidas juntas rondan el 14% del gasto y un mal recorte añade turnos. |
| **devbooster handoff: relevo determinista antes de /clear** (V05): Escribe desde git, spec activa, tarea, archivos tocados y último run un relevo de menos de 3k tokens. Un hook avisa al pasar 150k y SessionStart (matcher clear) lo reinyecta. Lo dicho solo en el chat se pierde. | existe en parte | M | 4/4/2 | probar antes | Ataca la caché leída, lo más caro. Pero ahorra el /clear, no el script. Empezar solo con el aviso por tamaño. El 56% y el 20-30% no están en medidas.md. |
| **devbooster ctx audit: podar el prefijo fijo según uso real** (V06): Cruza lo que se carga (MCP, skills, plugins, instrucciones, memoria) con lo usado en 30 días. Da bytes por fuente, lista de sin uso y diff propuesto de settings por proyecto. No aplica nada. | existe en parte | S | 3/3/2 | probar antes | El prefijo se paga en cada turno, así que podar rinde. Hacerlo una vez a mano con /context. El script, solo como sección de V02. Los 68k y 18k no están en medidas.md. |
| **run test: solo lo afectado y fallos con ubicación y 'nuevo o previo'** (V10): run test --affected elige tests por el diff (findRelatedTests o grafo), dice por qué y qué queda sin cubrir; si no puede acotar, no corre todo. Cada fallo trae test, esperado/recibido, frame y código, marcado nuevo o previo. Usar reportes JSON. | existe en parte | M | 3/2/2 | probar antes | Jest y Vitest ya eligen tests relacionados; envolverlos, sin grafo propio. 'Nuevo o previo' exige base y es frágil. Los 2,7M incluyen más que logs. |
| **code refs/impact: consumidores y tests reales de un diff** (V11): refs archivo#símbolo e impact --base: símbolos cambiados, usos por tipo, capas cruzadas, tests que los alcanzan y el comando de test acotado. Lo dinámico sale como 'desconocido', nunca como 'sin impacto'. | existe en parte | M | 3/2/3 | probar antes | Los 6M de grep cuadran. Un 30% menos sería cerca del 0,5% del gasto. El valor es calidad, no tokens. Probar antes LSP o LanguageService sin comando nuevo. |
| **Modo sin huella para repos de equipo** (V16): devbooster link [--preset] guarda el config fuera del repo; run, check, config, hooks y rules-check lo usan si el repo no tiene uno, y la salida dice 'config: local'. link --promote muestra el diff para subirlo. Nunca se usa en CI. | existe en parte | M | 3/1/2 | probar antes | Probar sin código: .devbooster local excluido con .git/info/exclude (hipótesis: run y check lo leen). Un segundo origen de config cuesta mantenerlo y diverge de CI. |
| **devbooster gen: piezas y vertical que nacen pasando check** (V23): gen page\|component\|hook\|store, y gen resource desde un contrato corto (entity, DTO, guards, tipos, tests en rojo). --dry-run y sin sobrescribir. Cada generador se prueba contra su preset. Empezar por piezas frontend. | nueva | L | 2/2/2 | probar antes | Los generadores son L y envejecen con cada convención. Cuánto boilerplate escribe el modelo no está medido: Write muestra solo la respuesta, no lo escrito. |
| **devbooster ui probe: evidencia visual por script** (V29): Con la app ya arrancada por ti: capturas en los anchos declarados, overflow, errores de consola e hidratación, axe y tamaños táctiles en unas 30 líneas y una hoja PNG. Solo con orden explícita de navegador. | nueva | M | 3/1/3 | probar antes | 1.277 llamadas de navegador, pero las imágenes no se miden y no se sabe cuánto es revisión. Meter un navegador en el CLI pesa en mantenimiento. |
| **Catálogo de piezas y 'ya lo hice' en todos tus repos** (V12): map card <Componente> (props, consumidores, client/server), map list y reuse find sobre los repos registrados, con firma, líneas y tests. Solo encuentra, no copia ni empaqueta (no es la forja). Trabajo y personal en índices separados. | nueva | L | 2/1/3 | no hacer | L, índice que envejece y sin medida de cuánto se reescribe. El 4% de relecturas no demuestra nada: solo cuenta Read con rango idéntico. Cerca de la forja ya descartada. |
| **run sin config: detectar la tarea** (V17): Sin YAML, detectar por lockfile, package.json, Cargo o pyproject; si hay duda, listar y no ejecutar. run --save escribe el YAML que hoy redacta el modelo en core-init. Ejecutar sin declarar exige enmendar la spec; run --save solo no. | choca con decision | M | 2/2/1 | no hacer | Choca con INV-1 y no hay evidencia nueva para reabrir. run --save cabe dentro de adopt (V15). |
| **Contrato backend: map api y contract diff** (V21): map api: una línea por ruta (permiso, body, respuesta, file:line), sin arrancar la app. contract diff --base: rutas quitadas, obligatorios nuevos, permisos perdidos y capa que falta por campo. Lo no resoluble sale como '?'. | existe en parte | L | 2/2/3 | no hacer | L, atado a un framework, pocos repos. Los 6k a 0,8k no están medidos. El análisis estático de rutas y permisos se queda en '?'. |
| **devbooster infra wiring: lo que la lambda usa frente a lo concedido** (V22): Cruza el template sintetizado con el AST del handler: env leída y no definida, comando SDK sin permiso IAM, permiso amplio sin uso. Empezar en warn con pocos servicios. No repite los chequeos de 009/030. | nueva | L | 2/1/3 | no hacer | AST contra IAM es L, frágil y de mantenimiento continuo por cada servicio. Para una persona no compensa. Sin medida de tokens. |
| **code move / migrate layout: codemod que reescribe imports** (V24): Plan origen, destino y motivo; con tu ok, git mv y reescritura de imports, alias y barrels. Comando aparte: check no escribe archivos. Árbol limpio y por carpetas. Lista lo que no pudo reescribir (mocks, strings). | nueva | L | 2/2/2 | no hacer | El IDE y el LanguageService ya mueven con imports. Frecuencia desconocida. Mocks y strings siguen a mano. |
| **devbooster deps: compuerta de dependencias nuevas** (V27): deps diff --base: solo paquetes nuevos, con edad, script de instalación y origen. Plantillas con cooldown y enableScripts:false, y acciones por SHA. Un paquete nuevo pide tu visto bueno. | nueva | M | 2/1/1 | no hacer | No hace falta comando: ajustar plantillas (cooldown, sin scripts, acciones por SHA) con lo que ya trae Yarn (versión necesaria sin verificar). |
| **devbooster mutate --changed: ¿los tests atrapan algo?** (V28): Muta solo líneas del diff en copia temporal, en serie y con tope; devuelve los mutantes vivos como file:line. Obligatorio solo en tier critical e informativo al inicio. Depende de --affected. | nueva | L | 2/1/2 | no hacer | Stryker ya existe. Es L, lento y carga una máquina que se bloquea. Ningún ahorro. |
