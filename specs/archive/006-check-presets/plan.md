# Technical plan — 006-check-presets

## Current context
- `check` carga un solo config: `executeCheck` llama a `ports.loadConfig(root, cwd, configPath)` (`src/infrastructure/cli/commands/check/check.ts:133`) y `loadCheckConfig` lee, valida con AJV y normaliza un único archivo (`src/infrastructure/config/CheckConfigLoader.ts:422`); el esquema exige las claves completas de cada regla y su `severity` solo admite `blocker`, `warn` o `info` (`check.schema.json:70`).
- `runCheck` evalúa todas las reglas sobre la lista de archivos completa y aplica la adopción sobre todos los hallazgos juntos (`src/application/queries/run-check.ts:57`, `:72`); `applyAdoption` agrupa por `id` de regla, así que dos reglas con el mismo `id` en ámbitos distintos se mezclarían.
- Los contextos de ejecución comparten una caché de análisis y lectura por llamada a `runCheck`; las reglas leen `ctx.files`, `ctx.fileSet` y `ctx.hasDirectory`.
- `main.ts` intercepta `supports`, `code context` y `git compact` antes de commander (`src/main.ts:9-15`) y el único mapeo de errores de commander a exit 2 es para `check` (`src/infrastructure/cli/DevBoosterCLI.ts:55`). El comando `list` oculto imprime las plantillas.
- La versión del paquete vive en `package.json` (`1.0.0`); no hay ningún selector de versión ni de presets. Las plantillas generan: react → `src/main.js`; react-next → `app/layout.tsx`, `app/page.tsx`; react-vite → `src/main.jsx`.
- Partida: `specs/capabilities/check/spec.md`, `specs/baselines/cli.md`, `specs/constitution.md`.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `check.schema.json` | `severity: off`, `extends`, `version` en la raíz del documento y `tests` en los diez tipos | RF-5, RF-8, RF-13, RF-17 |
| `src/domain/entities/CheckConfig.ts` | `off?`, `tests?`; tipos `RuleTest`, `ConfigScope`, `EffectiveRule` | RF-4, RF-5, RF-17 |
| `src/domain/entities/Finding.ts` | `layer?` y destino `off` en `Notice` | RF-5, RF-10 |
| `src/domain/rules/catalog.ts` | Catálogo estático de los 10 tipos: descripción, claves, severidad por defecto y ejemplo | RF-15, RF-16 |
| `src/domain/rules/version.ts` | `satisfiesVersion(rango, versión)` mínimo (exacta, `^`, `~`, `>=`) | RF-13 |
| `src/application/queries/layers.ts` | Función pura: fusiona capas por `id` sobre reglas en crudo y calcula, por regla, su ámbito, su capa y los directorios donde otra capa la pisa | RF-3, RF-4, RF-5 |
| `src/application/queries/run-check.ts` | `runChecks` por ámbitos; `runCheck` queda como envoltorio de un solo ámbito | RF-2, RF-3, RF-6, RF-19 |
| `src/application/queries/adoption.ts` | `applyAdoption` acepta `incomplete` y se llama por instancia de regla | RF-3, RF-5, RF-10 |
| `src/application/queries/effective-rules.ts`, `test-rules.ts` | Reglas efectivas de un directorio y ejecución de los casos en memoria | RF-14, RF-18 |
| `src/infrastructure/config/ConfigResolver.ts` | Descubre los configs en la lista de Git, lee presets integrados y por ruta, resuelve `extends` y valida cada documento | RF-1, RF-7..RF-13 |
| `src/infrastructure/presets/builtin.ts` | Presets `react`, `react-next` y `react-vite` como datos, con sus `tests` | RF-11, RF-12 |
| `src/infrastructure/cli/commands/{config,explain,test-rules}/…`, `src/main.ts`, `DevBoosterCLI.ts` | Comandos nuevos, `--package` en `check`, intercepción de `list`, exit 2 para sus errores de uso | RF-6, RF-14..RF-18 |

## Data model
```yaml
# .devbooster/config.yaml de la raíz
schema: 1
version: "^1.0.0"                     # solo en la raíz
extends: ["devbooster:react-next", "./presets/team.yaml"]
rules:
  - id: naming
    type: file-naming
    include: ["src/**"]
    patterns: ["*.ts"]
    tests:                             # opcional, cualquier tipo
      - name: "un hook mal nombrado falla"
        files: { "src/hooks/useX.ts": "export {};" }
        expect: [{ file: "src/hooks/useX.ts", line: 1 }]
# packages/api/.devbooster/config.yaml (rutas relativas a este directorio)
schema: 1
rules:
  - id: naming                          # pisa la de la raíz para packages/api
    severity: warn
    reason: "migración en curso"
  - id: legacy-rule
    severity: off
    reason: "se elimina en la v3"
```
Un preset es un archivo con solo `schema`, `rules` y `extends`. Ámbito efectivo: `{ dir, layer, rule, shadowedDirs[] }`, con `layer` como `raíz`, `packages/api` o `preset devbooster:react-next`. Sin `data-model.md`: el esquema vive en `check.schema.json`.

## Algorithms
```
resolve(root, files, { configPath?, packageDir? }):
  configs = configPath ? [ese archivo, dir ""] : { f ∈ files : f termina en ".devbooster/config.yaml" } (dir = lo anterior a "/.devbooster")
  si ninguno -> error "falta el config" ; para cada config: leer con el lector confinado, YAML (merge keys), clave por clave:
     version solo en dir "" (y en el de --config); extends -> resolver cada referencia en orden (profundidad <= 5, sin ciclos):
        devbooster:<n> -> builtin[n] (error listando nombres) ; ruta -> debe ser relativa, dentro del repo, versionada, sin salir por enlace
        un preset solo admite schema, rules y extends
     reglas de la capa = reglas de cada extends (en orden) y luego las propias (sustituyen por id)
  version del repo: satisfiesVersion(range, versión ejecutada) o error con las dos

layers (por directorio, de la raíz hacia abajo):
  efectivas(dir) = mezcla por id de efectivas(padre) con las de dir:  merged = { ...baja, ...alta }  (claves de primer nivel)
     si type difiere -> error con id y configs ; si merged.severity == "off" y falta reason -> error
  después se valida cada regla fusionada con el esquema y las comprobaciones semánticas actuales
  para cada regla de la raíz: shadowedDirs = directorios descendientes que redefinen su id (excluyen sus archivos)

runChecks(ports, scopes, root, options):
  files = lista de Git ; para cada ámbito (en orden de directorio):
     vista = archivos bajo dir con ruta relativa ; contexto compartido por ámbito (caché de análisis y lectura)
     para cada regla del ámbito: vista derivada sin los shadowedDirs ; hallazgos de la instancia -> prefijo "dir/" en `file`
        applyAdoption([regla], hallazgos, …) -> visibles y avisos (con layer)
     parse-errors del ámbito con prefijo
  si algún parse-error en la ejecución: sin avisos ready-to-raise
  luego, como hoy: --changed / --base / orden / resumen / exit

--package <dir>: ámbitos no relacionados (ni ancestros ni descendientes de <dir>) se omiten; los demás se evalúan y los hallazgos se filtran por <dir>

test-rules: para cada regla efectiva con tests y cada caso: runCheck con una sola regla, lista = claves de files, lector = contenido virtual,
  analizador y parser de Compose reales ; comparar multiconjunto { file, line? } con expect ; ruta insegura -> error de config
```
Orden de capas y de avisos estable: directorio, luego orden de las reglas.

## Contracts
- CLI: `devbooster check [--config <ruta>] [--format text|json] [--changed] [--base <ref>] [--package <dir>]`; `devbooster config [ruta] [--format text|json]`; `devbooster list rules [--format text|json]`; `devbooster explain <tipo>`; `devbooster test-rules [--format text|json]`. Exit 0/1/2 (`test-rules`: 1 si falla algún caso).
- `config` JSON: `{ directory, rules: [{ id, type, severity, layer, reason?, until?, off? }] }`; `list rules` JSON: `[{ type, description }]`; `test-rules` JSON: `{ cases: [{ rule, name, ok, diff? }], summary }`.
- Aviso: gana `layer` opcional (por ejemplo `preset devbooster:react-next`) y `to` puede ser `off`.

## Decisions (requieren aprobación del dueño)
- **D1. Fusión de capas sobre reglas en crudo y validación después.** Un paquete puede cambiar solo `severity` (RF-4.E1), así que el esquema completo no se puede aplicar antes de fusionar. Se valida cada documento de forma estructural (claves de primer nivel y `id`) y cada regla fusionada con el esquema actual; los errores citan el `id` y el archivo de la capa. Alternativa: exigir reglas completas en cada capa, descartada por contradecir la spec.
- **D2. `runChecks` por ámbitos y `runCheck` como envoltorio de un solo ámbito;** el puerto `resolveConfig` del comando es opcional y `loadConfig` sigue para un solo config. Así los tests anteriores no cambian y RF-19 se cumple sin enmiendas.
- **D3. Contexto compartido por ámbito y vista derivada por regla** (sin los directorios donde otra capa pisa el `id`): evita analizar un archivo varias veces y evita que una regla de la raíz evalúe lo que un paquete sustituyó.
- **D4. `severity: off` se normaliza a `off: true`** con `reason` obligatorio; no se evalúa y emite un aviso `downgrade` con destino `off`. Los tipos de severidad de los hallazgos no cambian.
- **D5. Presets integrados como datos TypeScript** validados con el mismo esquema y con sus propios `tests`, sin archivos YAML en el paquete publicado.
- **D6. Comparador de versiones mínimo propio** (exacta, `^`, `~`, `>=`), sin dependencias y sin etiquetas de versión previa.
- **D7. `list` se intercepta en `main.ts`** (como `code` y `git`): `list rules` y `list <otra cosa>` (exit 2) los atiende el comando nuevo y `list` sin argumento conserva el listado de plantillas.
- **D8. Catálogo estático de los 10 tipos** para `list rules` y `explain`, con un test que comprueba que cubre todos los tipos del esquema.
- **D9. `test-rules` reutiliza `runCheck` sobre puertos en memoria** (analizador y parser de Compose reales, lector virtual); no toca el disco ni Git.
- **D10. `--package` omite los ámbitos no relacionados, evalúa completos los relacionados y filtra los hallazgos por directorio**, como `--changed`.
- **D11. Los avisos de reglas heredadas incluyen `layer`;** un campo nuevo que solo aparece cuando hay una regla heredada rebajada o apagada.

## Constitution
Cumple 1 (puertos en `domain/ports`; lectura de archivos y de YAML solo en infraestructura), 2, 6 y 9. Sin dependencias nuevas. Sin violaciones.

## Test strategy
Jest ESM junto al código, sin red; los de descubrimiento y capas usan repos Git temporales o listas de archivos y lectores falsos.
| Escenarios | Nivel | Notas |
|---|---|---|
| RF-4, RF-5, RF-8, RF-10, RF-13 (lógica) | unit | `layers.ts` y `version.ts` con reglas en crudo |
| RF-1..RF-3, RF-6, RF-7, RF-9, RF-12 | integration | `ConfigResolver` con lista de Git y lector falsos; enlaces simbólicos con el lector real |
| RF-11 | integration | los archivos que genera cada plantilla (de `templates/*/files`) frente a su preset |
| RF-14..RF-16 | unit + integration | catálogo, comandos y formatos |
| RF-17, RF-18 | integration | `test-rules` con casos buenos, malos y código hostil |
| RF-19 | integration | las mismas salidas de HU-1 a HU-5 con un solo config |
| NFR-1 | manual | humo con un monorepo de 20 paquetes |
Testabilidad: el resolvedor recibe la lista de archivos y el lector; `runChecks` recibe los ámbitos ya resueltos.

## Risks and cross-layer
- **Regresión de HU-1 a HU-6 por tocar `runCheck`, `applyAdoption` y el comando:** envoltorio y parámetro opcional. Check: la suite de 36 suites sin cambios (B3).
- **Hallazgos con el mismo `id` en ámbitos distintos:** la adopción se aplica por instancia de regla. Check: RF-3.H1 y RF-4.H1 (B3).
- **Rutas relativas al config y mensajes:** los hallazgos llevan `file` desde la raíz, pero los mensajes de algunas reglas citan rutas relativas al ámbito. Check: RF-2.H1 y la demo (B3, B5).
- **Fusión por claves de primer nivel:** reemplaza arreglos y objetos completos (interpretación (d)). Check: RF-4.E1 (B2).
- **Ciclos y profundidad de `extends`:** tope de 5 y detección explícita. Check: RF-8.F1 y RF-8.S1 (B2).
- **Lectura de presets y configs:** solo archivos de la lista de Git, con el lector confinado. Check: RF-1.S1 y RF-9.S1 (B2).
- **`list` oculto:** se conserva sin argumento. Check: un test del comando antiguo (B5).
