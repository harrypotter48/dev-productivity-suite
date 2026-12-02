# Technical plan — 003-check-code-rules

## Current context
- El despacho por tipo vive en `src/domain/rules/index.ts:10-15` (un `case` por tipo); la ejecución las recorre en `src/application/queries/run-check.ts`.
- El contexto de ejecución lee y analiza cada archivo una sola vez y registra los `parse-error` (`src/domain/rules/context.ts:30-47`, `:62`), pero solo sabe producir imports (`ImportParser`, `src/domain/ports/ImportParser.ts`). No hay forma de obtener llamadas, `new`, accesos, directivas ni exports.
- El adaptador de `typescript` recorre el AST y devuelve solo imports (`src/infrastructure/check/TypeScriptImportParser.ts:61-84`); se carga de forma diferida (`src/infrastructure/check/typescript.ts`) y el lector confina y limita a 2 MiB (`src/infrastructure/fs/ConfinedFileReader.ts`).
- El esquema usa `if/then` por tipo (`check.schema.json:37`, rama de `import-boundaries` en `:176`); el loader valida patrones en `PATTERN_FIELDS` (`src/infrastructure/config/CheckConfigLoader.ts:68`, `:103`) y normaliza por tipo en `:209`.
- `main.ts` cablea el analizador de imports en `src/main.ts:62`.
- Partida: `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md` (capas con puertos en `src/domain/ports`, sufijo `.js`).

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/domain/entities/CheckConfig.ts` | `ForbiddenCodeRule` y `RequiredCodeRule` en la unión `Rule` | RF-16, RF-17 |
| `src/domain/ports/CodeAnalyzer.ts` | Puerto nuevo: hechos de un archivo (directivas, llamadas, `new`, accesos, exports, imports) o error | RF-1..6, RF-8, RF-15 |
| `src/domain/rules/context.ts` | `analyze(file)` con caché propia y los mismos `parse-error` | RF-15 |
| `src/domain/rules/code-names.ts` | Función pura: coincidencia de nombres por segmentos con `*`, y convenciones de export | RF-4, RF-10 |
| `src/domain/rules/forbidden-code.ts` | Evalúa `forbid` sobre los hechos de cada archivo | RF-1, RF-2, RF-3, RF-5, RF-6, RF-7 |
| `src/domain/rules/required-code.ts` | Evalúa `require` sobre los hechos | RF-9, RF-10, RF-11, RF-12, RF-13 |
| `src/domain/rules/index.ts` | Dos `case` nuevos | RF-17 |
| `src/infrastructure/check/typescript-imports.ts` | Extrae la recolección de imports a una función compartida | RF-8 (HU-2) |
| `src/infrastructure/check/TypeScriptCodeAnalyzer.ts` | Una pasada por el AST que produce todos los hechos | RF-1..6, RF-8, RF-14, RF-15 |
| `check.schema.json`, `src/infrastructure/config/CheckConfigLoader.ts` | Ramas `if/then` de los tipos nuevos, validación de nombres, convenciones y valores, normalización | RF-16 |
| `src/infrastructure/cli/commands/check/check.ts`, `src/main.ts` | `analyzer?` en `CheckCommandPorts` y cableado | RF-17 |

## Data model
```yaml
- id: no-console
  type: forbidden-code
  include: ["src/**"]
  exclude: ["**/*.test.ts"]            # opcional
  forbid:                              # al menos un tipo; cada lista no vacía
    call: ["console.*", "eval"]
    new: ["Date"]
    member: ["document.cookie", "process.env.*"]
    directive: ["use client"]
    export: ["star", "default"]
- id: hooks-client
  type: required-code
  include: ["src/hooks/**"]
  require:                             # al menos una exigencia
    directive: "use client"
    exports: "UPPER_SNAKE"             # UPPER_SNAKE | camelCase | PascalCase | glob con * ? [
    import: ["@/lib/http"]
    call: ["registerPlugin"]
```
Hechos por archivo (`CodeFacts`): `directives[{value,line}]`, `calls[{name,line}]`, `news[{name,line}]`, `members[{name,line}]`, `exports[{name,line,kind: "named"|"default"|"star"}]`, `imports[{specifier,line}]`. Sin `data-model.md`: el esquema vive en `check.schema.json`.

## Algorithms
```
analyze(file, text):                      # una pasada, sin ejecutar nada
  prologue: sentencias de cadena iniciales del archivo -> directives
  recorrer el AST:
    cadena de acceso (a.b, a?.b, a["b"], this.x) -> texto normalizado "a.b"; si la base no es un identificador
      o una cadena de accesos (foo().bar) no hay nombre
    CallExpression  -> calls (texto del llamado) ; NewExpression -> news
    cada nodo de acceso con nombre -> members (incluye tramos iniciales de a.b.c)
    declaraciones con `export`, `export { a as b }`, `export default`, `export * [as n] from` -> exports
    imports como en HU-2 (función compartida)

forbidden-code(rule):  para cada archivo analizable de include (y no exclude):
  facts = ctx.analyze(file) ; si hay error: ya registrado, continuar
  call/new/member: por cada hecho cuyo nombre coincide con alguna entrada -> hallazgo (archivo, línea)
  directive: si el prólogo contiene alguna entrada -> hallazgo en la línea de la directiva
  export: star -> exports kind star ; default -> exports kind default

required-code(rule):   para cada archivo analizable de include:
  directive: falta -> línea 1 ; exports: cada export con nombre que no cumple -> su línea ;
  import: cada patrón sin ningún import que coincida -> línea 1 ; call: cada nombre sin llamada -> línea 1

nameMatches(pattern, text): segmentos separados por "." ; "*" coincide con exactamente un segmento
exportMatches(spec, name): UPPER_SNAKE ^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$ ; camelCase ^[a-z][A-Za-z0-9]*$ ;
                           PascalCase ^[A-Z][A-Za-z0-9]*$ ; otro valor: glob de picomatch sobre el nombre
```

## Contracts
- Config y hallazgo como en Data model; los hallazgos usan `message`/`hint`/`adr`/`severity` de la regla (RF-17) con los mensajes por defecto: `Llamada prohibida: <nombre>`, `new prohibido: <nombre>`, `Acceso prohibido: <nombre>`, `Directiva prohibida: "<texto>"`, `export * prohibido`, `export default prohibido`, `Falta la directiva "<texto>"`, `El export <nombre> no cumple <convención>`, `Falta importar <módulo>`, `Falta llamar a <nombre>`.
- Puerto: `CodeAnalyzer.analyze(file, text) → { facts } | { error }`.

## Decisions (requieren aprobación del dueño)
- **D1. Puerto nuevo `CodeAnalyzer`, separado de `ImportParser`.** `import-boundaries` y los tests de HU-2 no se tocan; si una ejecución usa ambos tipos, el archivo se analiza dos veces (una por puerto, con caché propia). Alternativa: reemplazar `ImportParser` por `CodeAnalyzer`, que ahorra un análisis pero reescribe una historia ya aceptada.
- **D2. Una sola pasada por el AST** produce todos los hechos; un acceso sin base identificable (`foo().bar`) no genera nombre, así que nunca coincide.
- **D3. Coincidencia por segmentos, sin regex del usuario.** Evita expresiones costosas con config no confiable y mantiene `*` como un segmento (interpretación (b) de la spec).
- **D4. `require.exports` es una convención o un glob con comodín.** Un valor que no es una de las tres convenciones y no lleva `*`, `?` ni `[` es un error de config ("convención desconocida"); así RF-16.E1 se cumple tal como está escrito y se evita que `snake` se lea como un nombre literal.
- **D5. Directivas solo en el prólogo**: las sentencias de cadena iniciales del archivo; un comentario antes no las desplaza.
- **D6. Cuentan como export** las declaraciones con `export`, los nombres de `export { a as b }`, `export default` (nombre `default`) y los tipos e interfaces; `export *` no tiene nombre y no se evalúa en `require.exports`.
- **D7. Mismo límite de 2 MiB y captura de desbordamiento de pila** que en HU-2 (reutiliza `ConfinedFileReader`).
- **D8. Esquema `if/then`** con objetos `forbid` y `require` cerrados (`additionalProperties: false`), igual que los tipos de HU-2.

## Constitution
Cumple 1 (puerto en `domain/ports`; `typescript` solo en infraestructura), 2 (sufijo `.js`), 6 (AJV) y 9. Sin violaciones.

## Test strategy
Jest ESM junto al código, sin red; cada escenario tiene un test con su ID.
| Escenarios | Nivel | Notas |
|---|---|---|
| RF-1, RF-2, RF-3, RF-7, RF-9..13, RF-14, RF-15, RF-17 | unit | reglas con un analizador falso que entrega hechos |
| RF-4, RF-5, RF-6, RF-8, RF-1.E1, RF-3.E1, RF-10, RF-12 | integration | `TypeScriptCodeAnalyzer` con código fuente real |
| RF-15.S1 | integration | archivo enorme y anidación extrema |
| RF-16, RF-17 (config) | integration del loader | YAML temporales |
| NFR-1 | manual | humo con 2 000 archivos TypeScript |
Testabilidad: los hechos se pueden entregar directamente, de modo que las reglas se prueban sin disco ni `typescript`.

## Risks and cross-layer
- **Análisis de código ajeno (INV-3):** solo se lee y se parsea. Check: RF-8.S1 y RF-15.S1 (B2).
- **Un solo recorrido, más hechos por archivo:** memoria y tiempo; mitigado con la caché y D7. Check: humo de NFR-1 (B5).
- **Cambio de `typescript-imports.ts` compartido:** toca el analizador de HU-2. Check: los 18 suites de HU-2 siguen en verde (regresión, B2).
- **Mensajes y severidad de tipos nuevos:** pasan por `buildFinding` de HU-2. Check: RF-17 (B5).
- **Falsos negativos por alias de variables** (límite aceptado en la spec): no hay forma de detectarlos sin flujo de datos. Se documenta en la capability al archivar.
