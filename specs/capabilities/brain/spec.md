# Capability — brain (consulta del vault)
Estado actual de `devbooster brain search`, `read` y `find` tras los cambios 012-brain y 013-brain-find (`specs/archive/`).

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

### Buscar y leer en una llamada (`find`, 013)
- RF-24: CUANDO se ejecuta `find "<texto>"`, EL SISTEMA DEBERÁ entregar de la nota más relevante su texto sin frontmatter ni líneas en blanco.
- RF-25: CUANDO hay más resultados, EL SISTEMA DEBERÁ entregar de cada uno su conclusión, y del segundo y tercero además «cuándo no aplica» y sus secciones.
- RF-26: EL SISTEMA DEBERÁ encabezar cada resultado con referencia, tipo, estado, ruta, total de líneas y sucesora si la hay.
- RF-27: EL SISTEMA DEBERÁ seleccionar y ordenar como `search`, con las mismas opciones de ámbito y filtro.
- RF-28: SI el texto de la primera nota, con números, supera 3 000 caracteres, ENTONCES DEBERÁ cortarlo en líneas enteras, avisar y listar las secciones con su rango.
- RF-29: EL SISTEMA DEBERÁ limitar el texto a 5 resultados y 6 000 caracteres (`--limit`, `--max-chars`), descartando desde el último; el primero se acorta. Cabecera y pie se imprimen aunque el límite sea menor.
- RF-30: CUANDO se indica `--format json`, EL SISTEMA DEBERÁ dar la misma información sin recortes de texto, con `schema: 1`.
- INV-7: en la salida de texto de `find`, toda línea tomada del texto de una nota empieza con `<línea>|`.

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

## Límites conocidos
El filtro es por carpeta: una nota consultable que mencione un producto o un dato personal se devuelve con ese texto. `--include-personal` evita accesos accidentales; no impide que un agente la pase a propósito. Un repositorio que inyecte `DEVBOOSTER_VAULT` en la sesión puede apuntar la consulta a otra carpeta.
- El ranking usa BM25 con raíces de 6 letras y palabras vacías, y baja índices, borradores y obsoletas.
- Una sucesora enlazada por nombre de archivo que difiere de su título se muestra como «sucesora no disponible».
- `brain` se atiende en `src/main.ts` antes de commander, como `list rules` (desviación del principio 3 aceptada el 2026-12-23).
- `find`: los campos de cabecera pueden imitar los separadores « · »; los caracteres invisibles no se eliminan; los avisos del pie no quitan U+2028/2029.
