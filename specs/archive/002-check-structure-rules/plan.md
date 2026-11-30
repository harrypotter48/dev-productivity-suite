# Technical plan — 002-check-structure-rules

## Current context
- `runCheck` evalúa solo `file-naming` (`src/application/queries/run-check.ts:10`, `:32`), ordena por archivo, línea y regla (`:23`) y calcula el exit (`:41`).
- `Rule` es hoy solo `FileNamingRule` (`src/domain/entities/CheckConfig.ts:3`, `:12`); `Finding` tiene seis campos y ninguno opcional.
- El esquema del config admite un único tipo (`check.schema.json:19`); las validaciones semánticas de patrones viven en el loader (`src/infrastructure/config/CheckConfigLoader.ts:58-84`, llamadas en `:163`) y la normalización a `Rule[]` en `:167`.
- El comando imprime `hint` como "Sugerencia" (`src/infrastructure/cli/commands/check/check.ts:53`) y serializa el JSON en `:62`; los puertos se cablean en `src/main.ts:55-57`.
- `typescript` es solo devDependency (`package.json:56`). No existe ningún lector de contenido de archivos ni analizador.
- Baseline y capability de partida: `specs/baselines/cli.md`, `specs/capabilities/check/spec.md`. Constitución: capas con puertos en `src/domain/ports`, sufijo `.js`, AJV para validar.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/domain/entities/Finding.ts` | `adr?` opcional en `Finding` | RF-3 |
| `src/domain/entities/CheckConfig.ts` | `RuleBase` con `message`, `hint`, `adr`; `FolderStructureRule`, `ImportBoundariesRule`; `Rule` como unión | RF-1..3, RF-4, RF-7 |
| `src/domain/rules/finding.ts` | Constructor único de hallazgos que aplica `message`/`hint`/`adr` | RF-1, RF-2, RF-3 |
| `src/domain/rules/folder-structure.ts` | Función pura sobre la lista de archivos | RF-4, RF-5, RF-6 |
| `src/domain/rules/import-boundaries.ts` | Evalúa imports vía puertos `FileReader`, `ImportParser` y `ModuleResolver` | RF-7, RF-10, RF-11, RF-12, RF-13 |
| `src/domain/ports/FileReader.ts`, `ImportParser.ts`, `ModuleResolver.ts` | Tres puertos nuevos | RF-8, RF-9, RF-13 |
| `src/domain/rules/index.ts` | Registro `type → evaluador`; contexto por ejecución con caché de análisis y lista de `parse-error` | RF-13, RF-15 |
| `src/application/queries/run-check.ts` | Despacha por tipo, añade los `parse-error`, orden con desempate por mensaje | RF-13, RF-15 |
| `src/infrastructure/fs/ConfinedFileReader.ts` | Lee archivos del repo sin salir de la raíz ni de un tamaño máximo | RF-13, RF-9 |
| `src/infrastructure/check/TypeScriptImportParser.ts` | Extrae imports con el AST de `typescript` (carga diferida) | RF-8, RF-12, RF-13 |
| `src/infrastructure/check/TsconfigModuleResolver.ts` | Resuelve relativos, alias (`baseUrl`/`paths`, con `extends`) y paquetes | RF-9, RF-10 |
| `check.schema.json`, `src/infrastructure/config/CheckConfigLoader.ts` | Esquema por tipo (`if/then`), validación de `require`, `message`/`hint`/`adr` | RF-14, RF-1..3 (F1) |
| `src/infrastructure/cli/commands/check/check.ts`, `src/main.ts` | Puertos nuevos en `CheckCommandPorts`; línea `Decisión: <adr>` en texto | RF-3 |
| `package.json` | `typescript` pasa de devDependencies a dependencies | RF-8 |

## Data model
Config nuevo (cada regla acepta además `message`, `hint`, `adr`):
```yaml
rules:
  - id: feature-shape
    type: folder-structure
    folders: ["src/features/*"]   # obligatorio, no vacío
    exclude: ["src/features/legacy"]  # opcional
    require: ["index.ts", "components/"]  # obligatorio; nombres exactos, "/" final = carpeta
    adr: ADR-12
  - id: domain-pure
    type: import-boundaries
    from: ["src/domain/**"]       # obligatorio
    to: ["src/infrastructure/**", "axios", "@scope/*"]  # obligatorio
    except: ["src/domain/legacy/**"]  # opcional
    exclude: []                   # opcional, sobre archivos de origen
```
Hallazgo JSON: `rule, severity, file, line, message, hint` y, solo si la regla lo declara, `adr`. Regla reservada `parse-error` (blocker) para archivos ilegibles. Sin `data-model.md`: el esquema vive en `check.schema.json`.

## Algorithms
```
import-boundaries(rule, ctx):
  for file in files where analyzable(file.ext) and match(rule.from, file) and not match(rule.exclude, file):
    parsed = ctx.parse(file)               # caché por archivo; lee con FileReader, analiza con ImportParser
    if parsed.error: ctx.addParseError(file, parsed.error) ; continue     # una sola vez por archivo
    for imp in parsed.imports:             # {specifier, line}
      target = resolver.resolve(file, imp.specifier, fileSet)   # {kind:"path", path} | {kind:"package", name}
      if match(rule.except, file) or matchesTarget(rule.except, target, imp.specifier): continue
      if matchesTarget(rule.to, target, imp.specifier): emit finding(file, imp.line)

matchesTarget(patterns, target, specifier):
  path    -> match(patterns, target.path)
  package -> match(patterns, specifier) or match(patterns, target.name)

resolve(file, spec):
  relativo (./ ../): ruta normalizada; probar spec, spec+ext, spec/index+ext contra el conjunto de archivos;
                     si ninguna existe, devolver la ruta normalizada sin extensión (path)
  alias: tsconfig más cercano (con extends relativos dentro del repo, profundidad ≤ 5) → baseUrl/paths;
         si el candidato existe en el conjunto de archivos → path; si no resuelve o sale del repo → package
  otro: package (nombre = "@scope/pkg" o primer segmento)

folder-structure(rule, files):
  dirs = todos los ancestros de los archivos; para cada dir que coincide con folders y no con exclude:
    para cada entrada de require: archivo exacto dir/entry, o algún archivo bajo dir/entry/
    falta -> finding(file = dir, line 1)
```
Orden de salida: archivo, línea, regla y mensaje (desempate nuevo).

## Contracts
- Config y hallazgo como en Data model; `adr` aparece en texto como `Decisión: <adr>`.
- Puertos: `FileReader.read(root, file) → string` (rechaza con motivo si el archivo sale del repo, no se puede leer o supera el tamaño máximo); `ImportParser.parse(file, text) → {imports:[{specifier,line}]} | {error}`; `ModuleResolver.resolve(fromFile, specifier, files) → {kind:"path",path} | {kind:"package",name}`.

## Decisions (requieren aprobación del dueño)
- **D1. Seguir `extends` del tsconfig (rutas relativas dentro del repo, hasta 5 niveles).** Los repos reales heredan `paths` de una base; sin seguir `extends`, un alias válido se trataría como paquete y una frontera quedaría sin comprobar sin aviso. Alternativa: solo el tsconfig más cercano, como dice RF-9 literalmente; sería más simple pero con ese punto ciego. No cambia ningún RF.
- **D2. Detectar sintaxis rota con `parseDiagnostics` del `SourceFile` de `typescript`.** Es una propiedad interna pero estable y usada por herramientas conocidas. Alternativa: `ts.transpileModule` con diagnósticos, más lento y sin posiciones simples.
- **D3. Cargar `typescript` de forma diferida**, solo cuando hay una regla `import-boundaries`. Mantiene `check` rápido cuando solo hay reglas de nombres o estructura.
- **D4. Límite de 2 MiB por archivo analizado y captura de desbordamientos de pila.** Un archivo mayor o con anidación extrema produce `parse-error` en lugar de colgarse (RF-13.S1). El límite es una propuesta tuya por confirmar.
- **D5. `ConfinedFileReader`** resuelve el archivo con `realpath` y rechaza lo que sale de la raíz del repo (enlaces simbólicos incluidos); el mismo lector sirve para leer los `tsconfig`.
- **D6. Esquema por tipo con `if/then`** en `check.schema.json`: cada tipo valida sus propias claves y un tipo desconocido solo produce el error de `type`. Alternativa: `oneOf`, con errores mucho más ruidosos.
- **D7. Desempate por mensaje** en el orden de salida, necesario para que dos entradas faltantes de la misma carpeta salgan siempre igual (RF-4.E1, INV-2).
- **D8. `typescript` como dependencia de runtime** (aprobada en la entrevista; versión ya declarada `^5.8.3`). El dueño ejecuta `yarn install` para actualizar `yarn.lock`.

## Constitution
Cumple 1 (puertos en `domain/ports`; `typescript` y `fs` solo en infraestructura), 2, 6 (AJV) y 9 (`yaml`). La regla 2 se mantiene: los imports nuevos llevan `.js`. Sin violaciones.

## Test strategy
Jest ESM junto al código, sin red; los de integración usan repos Git y carpetas temporales. Cada escenario tiene un test con su ID.
| Escenarios | Nivel | Notas |
|---|---|---|
| RF-1, RF-2, RF-3 (H/E) | unit | constructor de hallazgos y renderizado |
| RF-3.S1 | integration | salida de texto y JSON con `adr` hostil |
| RF-4, RF-5, RF-6 | unit | función pura sobre listas de archivos; RF-4.F1 vía el comando con puertos falsos |
| RF-7, RF-10, RF-11, RF-15 | unit | puertos falsos de lectura, análisis y resolución |
| RF-8, RF-12, RF-13 | unit + integration | `TypeScriptImportParser` con fuentes de ejemplo; archivo enorme y anidación profunda reales |
| RF-9 | integration | repo temporal con tsconfig, `extends` y `paths` fuera del repo |
| RF-14, RF-1.F1..RF-3.F1 | integration del loader | YAML temporales |
| NFR-1 | manual | humo con 2 000 archivos TypeScript |
Testabilidad: el reloj no interviene; los puertos permiten probar reglas sin disco.

## Risks and cross-layer
- **Análisis de código ajeno (INV-3):** solo se parsea, nunca se ejecuta ni se resuelven módulos con `require`. Check: RF-7.S1 y RF-13.S1 (B4, B5).
- **Salida del repo por enlaces simbólicos o `paths`:** D5. Check: RF-9.S1 y RF-14.S1.
- **Cambio de contrato de salida (`adr`):** compatible, el campo es opcional; las pruebas de HU-1 (RF-13.H1) esperan seis claves exactas y siguen valiendo porque `adr` falta si no se declara. Check: RF-3.E1 y la regresión de RF-13.H1 de 001.
- **`runCheck` y los puertos nuevos:** el cableado en `main.ts` es el único consumidor de `CheckCommandPorts`. Check: el test de comando existente y la demo manual (B5).
- **Rendimiento con `typescript`:** D3 y caché de análisis. Check: humo de NFR-1 (B5).
- **Dependencia nueva:** `yarn.lock` cambia al mover `typescript` a dependencies; instalación a cargo del dueño.
