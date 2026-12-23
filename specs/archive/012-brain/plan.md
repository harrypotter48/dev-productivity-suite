# Plan técnico — 012-brain
> Departamento Design · Aprobado el 2026-12-22 · Base `6e744d3` (main).

## Contexto actual
- `src/main.ts` atiende `supports`, `code` y `git` antes de commander; lo demás lo compone y pasa a `DevBoosterCLI.ts`.
- `src/infrastructure/cli/commands/run/run.ts` es el precedente de un comando autocontenido; `DevBoosterCLI.ts` remapea a 2 los errores de uso de una lista de comandos.
- `src/infrastructure/cli/supports.ts` responde el handshake.
- `src/infrastructure/fs/ConfinedFileReader.ts` lee con confinamiento por `realpath` y límite de 2 MiB.
- `RepositoryFiles` depende de Git y no sirve para el vault (NFR-2).
- `yaml` y `ajv` ya son dependencias; no se añade ninguna.

## Estructura por capa
| Capa / módulo | Cambio | RF |
|---|---|---|
| `src/domain/brain/access.ts` | Clasificar una ruta relativa: común, trabajo, personal, privada o excluida; decidir si es consultable | RF-3, 4, 5, 23; INV-2, 3 |
| `src/domain/brain/note.ts` | Markdown a nota: título, conclusión, secciones con líneas, identificadores | RF-12, 13, 14 |
| `src/domain/brain/rank.ts` | Puntuar y ordenar | RF-6, 8, 9 |
| `src/domain/brain/resolve.ts` | Referencia a nota y cadena de sucesoras | RF-16, 17 |
| `src/domain/ports/VaultSource.ts` | Listar rutas consultables y leer una | RF-22, 23 |
| `src/infrastructure/brain/FileSystemVault.ts` | Recorrido sin enlaces simbólicos; lectura con `ConfinedFileReader` | RF-22, 23; NFR-2 |
| `src/infrastructure/brain/vault-location.ts` | Precedencia, comprobación de raíz y config de usuario | RF-1, 2; INV-5 |
| `src/infrastructure/brain/yaml-document.ts` | YAML sin mensajes; el paso a metadatos está en `note.ts`. Un frontmatter de más de 64 KiB no se interpreta | RF-18 |
| `src/application/queries/brain-search.ts`, `brain-read.ts` | Casos de uso sobre el puerto | RF-6 a 18 |
| `src/infrastructure/cli/commands/brain/` | Comandos, validación de opciones, texto y JSON | RF-10, 11, 19, 21 |
| `supports.ts`, `DevBoosterCLI.ts`, `main.ts` | Handshake, ayuda y atención de `brain` antes de componer lo demás (como `list rules`); los códigos de uso los resuelve el propio comando | RF-20, 21 |
| `brain.schema.json`, `package.json` (`files`) | Esquema del config de usuario | RF-2 |

## Modelo de datos
```ts
interface Note {
  path: string;            // relativa al vault, separador "/", NFC
  title: string;
  meta?: { tipo?: string; estado?: string; tags: string[]; aliases: string[]; reemplazadaPor?: string };
  lead?: string;           // cita inicial
  sections: { id: string; heading: string; from: number; to: number }[];
  body: string;
}
```
Config de usuario: `vault: /ruta/absoluta`; las demás claves se ignoran y no amplían el acceso (RF-5.F1).

## Algoritmos
Acceso (antes de abrir ningún archivo):
```text
segmentos en NFC y minúsculas
excluida si algún segmento empieza por ".", es "templates", o el archivo es AGENTS.md, CLAUDE.md o *.excalidraw.md
privada  si segmento[0] = "personal"
productos/trabajo/**                        → trabajo
productos/personal/**, projects/personal/** → personal
otra subcarpeta de productos/ o projects/   → excluida
resto                                       → común
consultable = común ∨ ámbito pedido ∨ (privada ∧ --include-personal)
```
Ranking: BM25 en memoria con pesos título 3, tags 2, conclusión 2, encabezados 1 y cuerpo 1; términos sin tildes, sin palabras vacías y recortados a 6 caracteres; factores `indice` 0,5, `borrador` 0,85 y `obsoleto` 0,3; empate por ruta.

## Contratos
```text
devbooster brain search "<texto>" [--vault p] [--scope trabajo|personal] [--include-personal]
    [--tags a,b] [--type t] [--limit 5] [--max-chars 2000] [--format text|json]
devbooster brain read <ref>... [mismas opciones de acceso] [--section id | --full] [--format text|json]
```
Texto de `search` (una entrada por nota; la referencia es el título si es único entre lo consultable, y si no la ruta):
```text
Build once, promote · conocimiento · vigente
  <conclusión>
— 7 más sin mostrar · sin --scope: productos no consultados
```
JSON: `{ "schema": 1, "results": [{ref, path, type, status, lead}], "omitted": n, "notices": [] }` en `search`; `{ "schema": 1, "notes": [...], "errors": [{ref, kind, candidates}], "notices": [] }` en `read`.

## Decisiones
- Referencias contra la lista de rutas consultables, sobre construir una ruta con la entrada del usuario: `..`, rutas absolutas y cambios de capitalización fallan por construcción, y lo excluido es indistinguible de lo inexistente.
- Filtrar antes de leer, sobre filtrar resultados: lo excluido no entra en conteos, avisos ni ranking.
- BM25 propio sin índice, sobre índice persistente, búsqueda semántica o una dependencia: un prototipo desechable recorrió 304 notas en 0,5 s. La misma configuración acertó 21 de 25 entre las tres primeras, solo una sobre la meta.
- Sin sinónimos de `Tags.md`: no mejoraron en el prototipo.
- Puerto propio `VaultSource`, sobre reutilizar `RepositoryFiles`: el vault no tiene que ser un repo Git.
- `brain.schema.json` aparte, sobre ampliar `booster.schema.json`, que describe proyectos generados (principio 6: validación con AJV).

## Constitución
Cumple 1, 2, 6, 8 y 9. Del 3 se desvía: `brain` se atiende en `main.ts` antes de commander, como ya hace `list rules`; el texto del principio no lo lista. No toca el generador (ruta crítica declarada).

## Seguridad (frontera nueva: repo y agente hacia el vault)
| Requisito verificable | Prueba |
|---|---|
| Ningún archivo no consultable se abre | puerto falso que registra las lecturas |
| No se lee config del repo | repo temporal con `.devbooster/config.yaml` que declara vault |
| YAML con errores o advertencias no se imprime | etiqueta sin resolver (learning 004) |
| Parsers lineales | entrada hostil de 1 MiB con umbral amplio (learning 004) |
| Sin secuencias de control del terminal en la salida | nota con ANSI |
| Cerrar el pipe no cambia el código de salida | `EPIPE` simulado (learning 001) |

Quitar los caracteres de control también en `--full` es una decisión de este plan.

## Estrategia de pruebas
| Nivel | Escenarios |
|---|---|
| Unit, dominio | RF-6, 8, 9, 12 a 18 y las reglas de RF-3 a 5 |
| Unit, aplicación con puerto falso | RF-3 a 5, 10, 11, 16, 17, 19 |
| Integración con vault sintético temporal | RF-1, 2, 5.S, 22, 23; INV-1 (huella antes y después) |
| CLI de extremo a extremo | RF-20, 21 y el flujo `search` → `read` |
| Manual del dueño | Las 25 preguntas de B0, NFR-1 y la demo |

## Riesgos
| Riesgo | Control |
|---|---|
| La meta 20/25 queda muy justa y el prototipo excluía Home, Tags y Glosario | Medir al cerrar B2; si falla, ajustar pesos con preguntas nuevas antes de seguir |
| `main.ts` compone todo antes de commander y penaliza el arranque | Los módulos de `brain` se cargan solo al ejecutar el comando |
| Cambiar `supports` rompe el handshake de Rigorkit | Regresión de las suites de `supports` |
| Archivos de iCloud no descargados | Error de lectura → aviso (RF-22) |
