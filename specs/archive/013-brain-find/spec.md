# Spec 013 — `devbooster brain find`: buscar y leer en una llamada
> Status: approved · Tier: story · DoD: critical · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: HU-12 — que consultar el vault con `brain` gaste menos tokens que no usarlo.
Artifacts: spec+tasks

## Context and goal
Con `search` y `read` un agente necesita varias llamadas por pregunta, y cada llamada reenvía el contexto. Un prototipo que entrega en una sola llamada la nota más relevante y un resumen de las siguientes gastó un 36 % menos de tokens que no usar `brain`, en 50 preguntas (medición del 2026-12-24).

## Users / actors
El dueño del vault y sus agentes de código.

## User stories
- H1: Como agente quiero preguntar al vault una sola vez y recibir lo necesario para responder y citar.

## Acceptance
El dueño ejecuta `devbooster brain find` sobre su vault y obtiene la nota más relevante con números de línea y las siguientes resumidas. La medición de tokens con el comando real la hace aparte, antes de instalarlo.

## Invariants
Rigen INV-1 a INV-6 de `specs/capabilities/brain/spec.md`.
- INV-7: En la salida de texto de `find`, toda línea tomada del texto de una nota empieza con su número de línea seguido de `|`.

## Functional requirements (EARS)
### Consulta (H1)
- RF-1: CUANDO se ejecuta `devbooster brain find "<texto>"`, EL SISTEMA DEBERÁ entregar de la nota más relevante su texto sin frontmatter ni líneas en blanco.
- RF-2: CUANDO `find` tiene más resultados, EL SISTEMA DEBERÁ entregar de cada uno su conclusión, y del segundo y tercero además su «cuándo no aplica» y los identificadores de sus secciones.
- RF-3: EL SISTEMA DEBERÁ encabezar cada resultado con referencia, tipo, estado, ruta y total de líneas, y con su sucesora cuando la nota esté reemplazada.
- RF-4: EL SISTEMA DEBERÁ seleccionar y ordenar los resultados de `find` igual que `search`, con las mismas opciones `--scope`, `--include-personal`, `--tags`, `--type` y `--vault`.
- RF-5: SI el texto de la primera nota, con sus números de línea, supera 3 000 caracteres, ENTONCES EL SISTEMA DEBERÁ cortarlo en líneas enteras, avisar y listar cada sección con su rango de líneas.
- RF-6: EL SISTEMA DEBERÁ limitar la salida de texto a 5 resultados y 6 000 caracteres, cambiables con `--limit` y `--max-chars`, descartando resultados enteros desde el último e indicando cuántos quedaron fuera; el primero nunca se descarta, se acorta su texto. Cada campo de cabecera se acorta a 200 caracteres y cada conclusión, lista de secciones o exclusión a 600; una línea acortada conserva su número. La cabecera y el pie se imprimen aunque el límite sea menor.
- RF-7: CUANDO se indica `--format json`, EL SISTEMA DEBERÁ imprimir un documento con `schema: 1` y la misma información sin recortes de texto, aplicando solo `--limit`.
- RF-8: SI nada coincide, ENTONCES EL SISTEMA DEBERÁ decirlo y salir con 0; SI la llamada no es válida o no hay vault, ENTONCES DEBERÁ salir con 2 como `search`.

## Non-functional requirements
`find` lee cada nota del vault una sola vez.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | nota con frontmatter | find | cuerpo numerado con la línea real del archivo |
| RF-1.E1 | edge | nota sin frontmatter y con líneas en blanco | find | numeración del archivo, sin blancas |
| RF-1.F1 | failure | otra nota ilegible | find | responde y avisa |
| RF-1.S1 | security | cuerpo con un encabezado falso y secuencias de control | find | línea numerada y sin controles |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | cuatro notas que coinciden | find | 2.ª y 3.ª con conclusión, no aplica y secciones; 4.ª solo conclusión |
| RF-2.E1 | edge | segunda nota sin conclusión | find | lo declara |
| RF-2.F | failure | n/a — no hay fallo propio; la lectura se cubre en RF-1.F1 | | |
| RF-2.S1 | security | conclusión y exclusión de varias líneas | find | todas numeradas |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | nota vigente | find | referencia, tipo, estado, ruta y total |
| RF-3.E1 | edge | nota obsoleta con sucesora | find | indica la sucesora |
| RF-3.F1 | failure | frontmatter ilegible | find | «sin metadatos» |
| RF-3.S1 | security | sucesora fuera del ámbito | find | «sucesora no disponible», sin nombre |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | varias notas | find y search | mismo orden |
| RF-4.E1 | edge | captura | find con y sin `--type inbox` | solo con la opción |
| RF-4.F1 | failure | `--tags` sin coincidencias | find | sin resultados |
| RF-4.S1 | security | notas en `personal/` y en productos | find sin opciones | nada de ellas |
| RF-4.S2 | security | las mismas | con `--scope` o `--include-personal` | solo lo pedido |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | nota de más de 3 000 caracteres | find | corte en línea entera, aviso y rangos |
| RF-5.E1 | edge | una sola línea enorme | find | línea acortada y marcada |
| RF-5.F | failure | n/a — no hay entrada de error | | |
| RF-5.S1 | security | encabezado de sección con controles | find | ids sin controles |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | siete coincidencias | find | cinco y «2 más sin mostrar» |
| RF-6.E1 | edge | `--max-chars` pequeño | find | queda el primero, acortado |
| RF-6.F1 | failure | `--limit 0` | find | código 2 |
| RF-6.S | security | n/a — el recorte no amplía lo legible | | |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | nota larga | find json | texto completo con líneas |
| RF-7.E1 | edge | sin coincidencias | find json | `results: []` |
| RF-7.F1 | failure | sin vault | find json | salida estándar vacía, código 2 |
| RF-7.S1 | security | nota en `personal/` | find json sin opción | ausente |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | nada coincide | find | «Sin resultados.», 0 |
| RF-8.E1 | edge | texto en blanco | find | código 2 |
| RF-8.F1 | failure | vault inexistente | find | código 2 |
| RF-8.S1 | security | error del sistema al leer el vault | find | sin ruta absoluta |

## Out of scope
Instalar el binario, editar el `AGENTS.md` del vault, el hook de Rigorkit y cambiar `search` o `read`.

## Completion criteria
Escenarios en verde, checker sin faltantes, revisión independiente y demo del dueño sobre su vault.

## Questions and answers
El dueño aprobó el triage y pidió terminar la implementación sin paradas intermedias (2026-12-24); aprobó la spec el 2026-12-24, ya implementada. Las decisiones salen del prototipo medido:
1. Nombre → `find`.
2. Resultados → 5: primero entero, 2.º y 3.º con exclusiones, 4.º y 5.º con conclusión.
3. Límites → 3 000 caracteres para la primera nota, 600 para cada «cuándo no aplica», 6 000 en total.

## Open questions
Ninguna.

## Delivery evidence
- Suites de `brain`: 186/186 (2026-12-24). Revisión de QA, seguridad y arquitectura, una ronda de correcciones y re-revisión sin hallazgos altos ni medios.
- Demo del dueño sobre su vault (2026-12-25).
- Medición con el comando compilado, 50 preguntas, una pasada: 2,13 M tokens frente a 3,34 M sin `brain` (−36 %); 50/50 frente a 49/50 en calificación a ciegas. La base sin `brain` es del día anterior.
- Aceptado por el dueño el 2026-12-25. Pendiente: lint y tests congelados (sin commit rojo todavía).
