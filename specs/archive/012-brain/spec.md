# Spec 012 — `devbooster brain`: buscar y leer el vault
> Status: approved · Tier: story (primer corte de la feature) · DoD: critical · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: HU-12 — consulta del Second Brain con menos tokens, tiempo y llamadas.

## Context and goal
Un agente abre varias notas solo para saber si alguna aplica. En la línea base B0 del 2026-12-22 la nota correcta quedó entre las tres primeras rutas en 10 de 25 preguntas. DevBooster debe resolver sin modelo de lenguaje la búsqueda, el filtrado y la lectura por partes, para que el agente lea solo lo que necesita.

## Users / actors
El dueño del vault y sus agentes de código (Claude, Codex, Cursor), en repos de trabajo y personales.

## User stories
- H1: Como agente quiero buscar en el vault y recibir las notas más útiles con su conclusión, para descartar sin abrirlas.
- H2: Como agente quiero leer solo la parte de una nota que necesito.
- H3: Como dueño quiero que la consulta no cruce trabajo, personal y vida privada sin pedirlo.

## Acceptance
Con las 25 preguntas de B0 que tienen nota objetivo, al menos 20 devuelven una fuente esperada entre los tres primeros resultados de `search`, con el ámbito propio de cada pregunta.

## Definiciones
- **Lo común**: toda nota del vault que no pertenezca a un ámbito ni esté excluida. Los archivos sueltos en `productos/` y `projects/` son comunes.
- **Excluido siempre**: `templates/`, carpetas y archivos ocultos, `AGENTS.md`, `CLAUDE.md` y dibujos, a cualquier profundidad; y cualquier subcarpeta de `productos/` o `projects/` sin ámbito asignado.
- **Nota**: archivo Markdown consultable. **Dibujo**: archivo `.excalidraw.md`. **Captura**: nota de tipo `captura`.
- **`personal/`**: solo la carpeta de ese nombre en la raíz del vault.
- **Raíz del vault**: directorio indicado con ruta absoluta que contiene `.obsidian/` y que no está dentro de otro directorio que la contenga.
- **Config de usuario**: `~/.config/devbooster/brain.yaml`, con la clave `vault`.
- **Ámbito**: `trabajo` es lo común más `productos/trabajo/`; `personal` es lo común más `productos/personal/` y `projects/personal/`.
- **Referencia**: la ruta de la nota dentro del vault, su título o un alias, resueltos en ese orden. Título: el primer `#` o, si falta, el nombre del archivo.
- **Metadatos**: `tipo`, `estado`, `tags` y `aliases` del frontmatter.
- **Conclusión**: la cita inicial que sigue al título.

## Invariants
- INV-1: `brain` nunca crea, modifica ni borra archivos del vault.
- INV-2: Sin `--include-personal`, ninguna salida contiene contenido, título ni ruta de `personal/`.
- INV-3: Ninguna salida contiene notas de un producto fuera del ámbito pedido.

INV-2 e INV-3 protegen las notas de esas carpetas: contenido, título, ruta, conteos y candidatas. El texto de una nota consultable que las mencione queda en «Límites conocidos».
- INV-4: `brain` no usa la red ni ejecuta contenido del vault.
- INV-5: La configuración versionada de un repositorio nunca determina la ruta del vault ni amplía lo que se puede leer. El entorno de la sesión queda en «Límites conocidos».
- INV-6: El mismo vault, la misma entrada y la misma versión producen la misma salida.

## Functional requirements (EARS)
### Vault y ámbito (H3)
- RF-1: CUANDO se ejecuta `devbooster brain search` o `read`, EL SISTEMA DEBERÁ tomar la ruta del vault de la primera fuente declarada entre `--vault`, `DEVBOOSTER_VAULT` y el config de usuario.
- RF-2: SI no hay fuente declarada, o la primera declarada no da una raíz de vault legible, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 sin probar otra, indicando las tres formas de configurarlo.
- RF-3: CUANDO se indica `--scope trabajo` o `--scope personal`, EL SISTEMA DEBERÁ limitar búsqueda y lectura a ese ámbito.
- RF-4: SI no se indica `--scope`, ENTONCES EL SISTEMA DEBERÁ usar solo lo común y avisar de que no se consultaron productos.
- RF-5: CUANDO se indica `--include-personal`, EL SISTEMA DEBERÁ añadir `personal/` a lo consultable en esa llamada.
### Búsqueda (H1)
- RF-6: CUANDO se ejecuta `search "<texto>"`, EL SISTEMA DEBERÁ devolver las notas que contengan al menos una palabra, ordenadas por relevancia según título, tags, conclusión, encabezados y cuerpo, sin distinguir tildes ni mayúsculas, y con los empates por ruta.
- RF-7: EL SISTEMA DEBERÁ mostrar de cada resultado su referencia, tipo, estado y conclusión.
- RF-8: CUANDO se indica `--tags` o `--type`, EL SISTEMA DEBERÁ devolver solo las notas que tengan todos esos tags y ese tipo.
- RF-9: SI no se indica `--type captura` o su equivalente `--type inbox`, ENTONCES EL SISTEMA DEBERÁ excluir las capturas de la búsqueda.
- RF-10: EL SISTEMA DEBERÁ limitar la salida de texto a 5 resultados y 2 000 caracteres en total, cambiables con `--limit` y `--max-chars`, descartando resultados enteros e indicando cuántos quedaron fuera; con `--format json` solo aplica el límite de resultados.
- RF-11: SI ninguna nota coincide, ENTONCES EL SISTEMA DEBERÁ decirlo y terminar con código 0.
### Lectura (H2)
- RF-12: CUANDO se ejecuta `read <referencia>...`, EL SISTEMA DEBERÁ imprimir de cada nota su ruta, estado, conclusión, cuándo aplica, cuándo no aplica y los identificadores de las demás secciones.
- RF-13: SI la nota carece de conclusión, de «cuándo aplica» o de «cuándo no aplica», ENTONCES EL SISTEMA DEBERÁ indicar por separado cada ausencia.
- RF-14: CUANDO se indica `--section <id>`, EL SISTEMA DEBERÁ imprimir, con sus líneas de origen, cada sección de nivel `##` que tenga ese identificador, incluidos sus subapartados.
- RF-15: CUANDO se indica `--full`, EL SISTEMA DEBERÁ imprimir la nota completa, sin recorte.
- RF-16: SI la referencia no existe en lo consultable, es ambigua o la sección no existe, ENTONCES EL SISTEMA DEBERÁ terminar con código 1 y distinguir el caso, listando candidatas o secciones disponibles.
- RF-17: CUANDO una nota tiene estado `obsoleto` y declara `reemplazada_por`, EL SISTEMA DEBERÁ indicar la sucesora directa y la última de la cadena; SI una sucesora no es consultable o no existe, ENTONCES DEBERÁ indicar «sucesora no disponible» sin su nombre y no seguir la cadena.
### Robustez y salida
- RF-18: SI una nota tiene el frontmatter ausente o ilegible, ENTONCES EL SISTEMA DEBERÁ seguir ofreciéndola y marcarla sin metadatos.
- RF-19: CUANDO se indica `--format json`, EL SISTEMA DEBERÁ imprimir en la salida estándar un único documento JSON con `schema: 1`, la misma información consultable, los avisos y las referencias no resueltas; con código 2 la salida estándar queda vacía y el error va a la salida de errores.
- RF-20: CUANDO se ejecuta `devbooster supports brain`, EL SISTEMA DEBERÁ imprimir `devbooster-supports-v1` y salir con 0 sin leer el vault.
- RF-21: SI el texto de búsqueda está vacío, una opción tiene un valor no admitido, `--limit` o `--max-chars` no es un entero positivo, o se combinan `--section` y `--full`, ENTONCES EL SISTEMA DEBERÁ terminar con código 2 indicando el problema.
- RF-22: SI una nota no puede leerse o supera 2 MiB, ENTONCES EL SISTEMA DEBERÁ omitirla de la búsqueda con un aviso, y terminar con código 1 si era la pedida.
- RF-23: EL SISTEMA DEBERÁ ignorar los enlaces simbólicos dentro del vault.

## Non-functional requirements
- NFR-1: `search` sobre 1 000 notas sintéticas termina en menos de 1 s en la máquina del dueño.
- NFR-2: El vault puede no ser un repositorio Git.
- NFR-3: Los tests y ejemplos del repo usan solo notas sintéticas.

## Encabezados reconocidos (contrato de plantillas v0)
| id | Encabezados |
|---|---|
| `cuando_aplica` | Cuándo aplica |
| `cuando_no_aplica` | Cuándo no aplica, Límite |
| `decision`, `contexto`, `consecuencias` | Decisión, Contexto, Consecuencias |
| `alternativas` | Alternativas descartadas |
| `sintoma`, `causa`, `solucion` | Síntoma, Causa, Solución |
| `deteccion` | Cómo detectarlo, Cómo detectarlo la próxima vez |

Cualquier otro encabezado `##` se lee con un identificador derivado de su texto: minúsculas, sin tildes y con guiones. Esta tabla vale para este corte; los cambios de plantillas entran después.

## Test scenarios
| ID | Tipo | Dado | Al invocar | Resultado |
|---|---|---|---|---|
| RF-1.H1 | happy | las tres fuentes apuntan a vaults distintos | `search` con `--vault` | usa el de `--vault` |
| RF-1.E1 | edge | solo existe el config de usuario | `search` | usa ese vault |
| RF-1.F1 | failure | `--vault` apunta a algo inexistente y el entorno es válido | `search` | código 2, no usa el del entorno |
| RF-1.S1 | security | el repo actual declara una ruta de vault | `search` | se ignora |
| RF-2.H | n/a — el caso correcto es RF-1.H1 | | | |
| RF-2.E1 | edge | la ruta es un archivo, relativa, o un directorio sin `.obsidian/` | `search` | código 2 |
| RF-2.F1 | failure | no hay ninguna fuente | `search` | código 2 con las tres formas |
| RF-2.S1 | security | `--vault` apunta a `personal/` o a una carpeta de producto del vault, con o sin `.obsidian/` propio | `search` | código 2 por no ser raíz |
| RF-2.E2 | edge | entorno inválido y config de usuario válido | `search` | código 2, sin usar el config |
| RF-2.F2 | failure | config de usuario ilegible o con `vault` vacío | `search` | código 2 |
| RF-3.H1 | happy | hay una nota de cada producto | `search --scope trabajo` | la de trabajo y ninguna personal |
| RF-3.E1 | edge | `--scope personal` y nota en `projects/personal/` | `search` | aparece |
| RF-3.F1 | failure | `--scope otro` | `search` | código 2 con los valores válidos |
| RF-3.S1 | security | `--scope personal` | `read` de una ruta de `productos/trabajo/` | código 1, igual que una nota inexistente |
| RF-3.S2 | security | `--scope trabajo` | `read` por ruta, título y alias de una nota de producto personal | código 1, igual que inexistente |
| RF-3.S3 | security | nota única en `personal/` | `search` y `read` con `--scope personal` sin `--include-personal` | no aparece ni se lee |
| RF-4.H1 | happy | hay notas comunes y de productos | `search` | solo comunes y aviso |
| RF-4.E1 | edge | solo coinciden notas de producto | `search` | sin resultados y aviso |
| RF-4.F | n/a — omitir la opción no es un error | | | |
| RF-4.S1 | security | nota de producto | `read` sin `--scope` | código 1 |
| RF-5.H1 | happy | nota en `personal/` | `read` con `--include-personal` | la imprime |
| RF-5.E1 | edge | `--include-personal` sin `--scope` | `search` | común más `personal/`, sin productos |
| RF-5.F1 | failure | el config del repo o el de usuario piden incluir `personal/` | `search` | sigue excluida |
| RF-5.S1 | security | enlace simbólico en lo común que apunta a `personal/` o fuera del vault | `search` y `read` | no se sigue ni se nombra |
| RF-5.S2 | security | enlace desde un producto a `personal/` o a un producto ajeno | `search` y `read` | no se sigue ni se nombra |
| RF-6.H1 | happy | una nota trata el tema y otra lo menciona una vez | `search` | la primera va antes |
| RF-6.E1 | edge | la consulta difiere en tildes y mayúsculas | `search` | la encuentra |
| RF-6.E4 | edge | dos notas con la misma relevancia; solo una palabra de la consulta coincide | `search` | aparecen, ordenadas por ruta |
| RF-6.F1 | failure | consulta vacía | `search` | código 2 |
| RF-6.S1 | security | el término solo está en `personal/` | `search` | sin resultados |
| RF-6.S2 | security | una nota contiene instrucciones, enlaces web y bloques ejecutables | `search` y `read` | solo texto; sin red ni ejecución |
| RF-6.E2 | edge | la misma consulta dos veces sobre el mismo vault | `search` | salida idéntica |
| RF-6.E3 | edge | vault de solo lectura | `search` y `read` | funcionan y el vault queda igual |
| RF-7.H1 | happy | nota en borrador con conclusión | `search` | muestra estado y conclusión |
| RF-7.E1 | edge | nota sin conclusión | `search` | lo indica |
| RF-7.F | n/a — los metadatos ilegibles son RF-18 | | | |
| RF-7.S | n/a — el filtrado previo lo cubren RF-3 y RF-5 | | | |
| RF-8.H1 | happy | tags `ci` y `ci-cd` en notas distintas | `search --tags ci` | solo la de `ci` |
| RF-8.E1 | edge | dos tags pedidos | `search --tags a,b` | solo notas con ambos |
| RF-8.F1 | failure | tag que ninguna nota tiene | `search` | sin resultados, código 0 |
| RF-8.S1 | security | `--type indice` sin `--scope` | `search` | no lista índices que estén dentro de un producto |
| RF-9.H1 | happy | una captura coincide | `search --type inbox` | aparece |
| RF-9.E1 | edge | `--type captura` | `search` | igual que `inbox` |
| RF-9.F1 | failure | una captura coincide | `search` sin `--type` | no aparece |
| RF-9.S | n/a — el ámbito se aplica igual que en RF-3 | | | |
| RF-10.H1 | happy | 12 coincidencias | `search` | 5 resultados y 7 omitidos |
| RF-10.E1 | edge | conclusiones muy largas | `search` | no supera 2 000 caracteres e indica el recorte |
| RF-10.E2 | edge | `--format json` con conclusiones largas | `search` | respeta 5 resultados sin recortar caracteres |
| RF-10.F1 | failure | `--max-chars` menor que un resultado | `search` | ningún resultado e indica cuántos quedaron fuera |
| RF-10.S1 | security | 3 coincidencias comunes y 4 en `personal/` y en productos | `search` sin `--scope` | el total y los omitidos solo cuentan las comunes |
| RF-11.H1 | happy | tema sin notas | `search` | mensaje y código 0 |
| RF-11.E1 | edge | vault vacío | `search` | mensaje y código 0 |
| RF-11.F | n/a — los errores de vault son RF-2 | | | |
| RF-11.S1 | security | el término solo está en un producto ajeno | `search --scope personal` | sin resultados, sin revelar que existe |
| RF-12.H1 | happy | nota con ambas condiciones y ejemplo | `read` | condiciones y el id `ejemplo`, sin su texto |
| RF-12.E1 | edge | dos referencias | `read` | ambas en el orden pedido |
| RF-12.F1 | failure | una referencia válida y otra inexistente | `read` | imprime la válida, informa la otra y código 1 |
| RF-12.S1 | security | ruta con `..` hacia fuera del vault | `read` | código 1 sin leer |
| RF-12.S2 | security | ruta con `..` que cruza de lo común a una carpeta excluida | `read` | código 1 |
| RF-12.S3 | security | ruta absoluta, o `Personal/` con otra capitalización o forma Unicode | `read` | código 1 sin leer |
| RF-12.S4 | security | título y alias presentes solo en `personal/` | `read` sin la opción | igual que inexistente |
| RF-13.H | n/a — el caso completo es RF-12.H1 | | | |
| RF-13.E1 | edge | nota sin «Cuándo aplica» y con «Cuándo no aplica» | `read` | declara ausente la primera y muestra la segunda |
| RF-13.E2 | edge | nota con «cuándo aplica» y sin «cuándo no aplica» | `read` | muestra la primera y declara ausente la segunda |
| RF-13.F1 | failure | nota sin cita inicial | `read` | «sin conclusión» |
| RF-13.S | n/a — no cambia lo consultable | | | |
| RF-14.H1 | happy | aprendizaje con «Cómo detectarlo la próxima vez» | `read --section deteccion` | solo esa sección y sus líneas |
| RF-14.E1 | edge | encabezado dentro de un bloque de código | `read --section` | no se toma como sección |
| RF-14.E2 | edge | dos encabezados con el mismo identificador, con subapartados | `read --section` | imprime ambos completos |
| RF-14.F1 | failure | id de sección vacío | `read --section` | código 2 |
| RF-14.S | n/a — no cambia lo consultable | | | |
| RF-15.H1 | happy | nota válida | `read --full` | la nota completa |
| RF-15.E1 | edge | nota de más de 2 000 caracteres | `read --full` | sin recorte |
| RF-15.F1 | failure | referencia inexistente | `read --full` | código 1 |
| RF-15.S | n/a — la referencia se valida como en RF-12.S1 | | | |
| RF-16.H1 | happy | título inexistente | `read` | código 1, «no existe» |
| RF-16.E1 | edge | dos notas con el mismo título | `read` | código 1 con ambas rutas |
| RF-16.F1 | failure | sección inexistente | `read --section` | código 1 con las disponibles |
| RF-16.S1 | security | título duplicado entre lo común y `personal/` | `read` | resuelve la común sin mencionar la otra |
| RF-16.S2 | security | título duplicado entre lo común y un producto ajeno | `read` | resuelve la permitida; las candidatas no incluyen la ajena |
| RF-17.H1 | happy | obsoleta con sucesora | `read` | indica la sucesora |
| RF-17.E1 | edge | sucesoras en ciclo | `read` | termina y avisa del ciclo |
| RF-17.E2 | edge | cadena de tres notas | `read` de la primera | indica la segunda y la tercera |
| RF-17.F1 | failure | sucesora inexistente | `read` | «sucesora no disponible» |
| RF-17.S1 | security | sucesora en `personal/` | `read` | la misma salida que con una inexistente, sin su nombre |
| RF-17.S2 | security | cadena con una nota de producto ajeno en medio | `read` | «sucesora no disponible»; no muestra nada posterior |
| RF-18.H1 | happy | nota sin frontmatter | `search` | aparece marcada sin metadatos |
| RF-18.E1 | edge | nota sin frontmatter y `--type` | `search` | no aparece |
| RF-18.F1 | failure | YAML roto | `search` | las demás notas siguen apareciendo |
| RF-18.S1 | security | frontmatter roto con texto sensible | `search` | el aviso no copia el YAML |
| RF-19.H1 | happy | resultados | `search --format json` | un documento JSON válido |
| RF-19.E1 | edge | sin resultados | `search --format json` | lista vacía |
| RF-19.E2 | edge | `read` con una referencia válida y otra inexistente | `--format json` | un documento con ambas y código 1 |
| RF-19.F1 | failure | `--format xml` | `search` | código 2 |
| RF-19.S1 | security | coincidencias excluidas | `search --format json` sin `--scope` | no contiene rutas, títulos ni conteos excluidos |
| RF-20.H1 | happy | versión con `brain` | `supports brain` | handshake y código 0 |
| RF-20.E1 | edge | sin vault configurado | `supports brain` | mismo handshake |
| RF-20.F1 | failure | `supports brain extra` | la invocación | código 1 sin salida |
| RF-20.S | n/a — no lee datos | | | |
| RF-21.H1 | happy | opciones válidas | `search` | se ejecuta |
| RF-21.E1 | edge | consulta solo con espacios | `search` | código 2 |
| RF-21.F1 | failure | `--limit abc` o `--section` con `--full` | `search` o `read` | código 2 |
| RF-21.S1 | security | valor no admitido con un vault válido | `search` | el error no nombra notas |
| RF-22.H1 | happy | notas legibles | `search` | sin avisos |
| RF-22.E1 | edge | nota de más de 2 MiB | `read` | código 1 con la causa |
| RF-22.F1 | failure | una nota sin permiso de lectura | `search` | las demás aparecen, con aviso |
| RF-22.S1 | security | nota ilegible en `personal/` | `search` sin la opción | sin aviso sobre ella |
| RF-23.H1 | happy | vault sin enlaces | `search` | todas las notas consultables |
| RF-23.E1 | edge | enlace a otra nota común; la raíz del vault es un enlace | `search` | la nota sale una vez y la raíz funciona |
| RF-23.F1 | failure | enlace roto | `search` | se ignora sin error |
| RF-23.S1 | security | enlace a una carpeta excluida | `read` por el enlace | código 1 |

## Out of scope
`related`, `template`, `validate`, `audit`, índice persistente, búsqueda semántica, escritura en el vault, cambios en Rigorkit y en las plantillas del vault, y archivo del vault para ampliar encabezados.

## Límites conocidos
El filtro es por carpeta: una nota consultable que mencione un producto o un dato personal se devuelve con ese texto. `--include-personal` evita accesos accidentales; no impide que un agente la pase a propósito. Un repositorio que inyecte `DEVBOOSTER_VAULT` en la sesión puede apuntar la consulta a otra carpeta.

## Completion criteria
- Todos los escenarios con test en verde y el comprobador sin faltantes.
- El dueño busca el texto literal de las 25 preguntas de B0, con el ámbito de cada una, y se cumple la meta de aceptación.
- Medición de NFR-1 sobre 1 000 notas sintéticas, con su resultado en la evidencia.
- Demo real: buscar escenarios de un spec y leer solo «Tipos».
- Revisión de seguridad de INV-1 a INV-6 y regresión de `supports`.

## Questions and answers
1. Ruta del vault → `--vault`, entorno y config de usuario.
2. `personal/` → excluida, con opción explícita por llamada.
3. Trabajo y personal → cada llamada indica dónde se trabaja; sin `--scope`, solo lo común.
4. Capturas → solo al pedirlas con `--type inbox`.
5. Encabezados → definidos en DevBooster.
6. Metas → 20 de 25, menos de 1 s, 2 000 caracteres.
7. Hallazgos de la primera revisión → el dueño aceptó las 17 propuestas: carpetas, raíz, enlaces, config, precedencia, coincidencia, referencias, metadatos, límites, códigos, lectura, secciones, obsoletas y validación.
8. Segunda revisión → raíz marcada por `.obsidian/` y sin otra por encima; sucesora no consultable igual que inexistente.

## Open questions
Ninguna.

## Delivery evidence
- Clarificación 2026-12-22: dos rondas de revisión independiente. Los hallazgos altos y medios quedaron resueltos con decisiones del dueño. Los dos últimos cambios no pasaron una tercera ronda. Aprobada por el dueño el 2026-12-22.
- 2026-12-22 · `yarn test src`: 70 suites, 802 tests en verde y 4 `todo`. `check-scenarios` cubre los 111 escenarios; `check-branch-trace --base 6e744d3` pasa.
- Acceptance, medición provisional desde Jest sobre el vault del dueño: fuente esperada entre las tres primeras en 23 de 25 (primera en 21). El ámbito de cada pregunta se dedujo de la carpeta de su fuente. Falta la corrida del dueño con el binario compilado.
- Revisiones independientes de calidad, seguridad y arquitectura: sin hallazgos altos. Una ronda de correcciones con tests en `brain-review.test.ts`; la segunda revisión de calidad no dejó altos ni medios.
- Freeze: los tests de B1 siguen como en `bbfef2e`. Los de B2 y B3 no tienen commit rojo; se fallaron antes de implementar (53 y 30 fallos por aserción). Al escribir `read` se corrigieron tres expectativas propias de `brain-read.test.ts` (dos referencias que no eran título ni ruta y una lista de secciones que contradecía RF-12).
- `yarn lint` (2026-12-23): 0 errores, 29 avisos, tras corregir la supresión mal colocada en `format.ts`; tests de `commands/brain`: 91/91.
- Tests congelados: `check-frozen-tests --base 6e744d3 --red a60f34c` PASS, 0 incidencias. Contra `bbfef2e` solo señala los cinco tests que añade `a60f34c`, el segundo red (commit posterior a la implementación); los tests de `bbfef2e` no cambiaron.
- Corridas a pedido del dueño (2026-12-23), con `node dist/main.js`: `yarn build` exit 0; `yarn test src` 70 suites, 802 en verde, 4 todo.
- NFR-1: 1 000 notas sintéticas de ~4,7 KB, 7 corridas, mediana 387 ms y máximo 406 ms.
- B0: 25 preguntas con nota objetivo, 23 entre las tres primeras y 21 primeras (meta 20); fallan la 13 y la 15. Las 29 y 30, que apuntan a `AGENTS.md`, no cuentan porque ese archivo está excluido.
- Demo: `search "escenarios de un spec"` la devuelve primera y `read --section tipos` imprime solo esa sección.
- Aceptado por el dueño el 2026-12-23, con la desviación de arquitectura y el ranking como están; las sucesoras por nombre de archivo quedan diferidas.
