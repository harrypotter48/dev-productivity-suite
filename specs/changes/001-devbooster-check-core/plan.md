# Technical plan — 001-devbooster-check-core

## Current context
- Arquitectura: casos de uso en `src/application/{mutations,queries}`, puertos en `src/domain/ports/*.ts`, adaptadores en `src/infrastructure/*` (`src/application/mutations/create-project.ts:6-11` recibe los puertos por objeto).
- Entrada: `src/main.ts:8-15` intercepta `supports`, `code context` y `git compact`; lo demás pasa a commander con carga diferida (`:17-29`). `supports` solo conoce helpers bash (`src/infrastructure/cli/run-helper.ts:12-14`).
- Commander termina el proceso con exit 1 ante un uso incorrecto; INV-4 exige solo 0/1/2 para `check`.
- Validación existente: `ConfigValidator` valida otro esquema (`booster.schema.json`), imprime en consola y cae a un esquema mínimo si no carga (`src/infrastructure/config/ConfigValidator.ts:13-31`). Ese respaldo silencioso contradice RF-4 e INV de "nunca pasar en silencio".
- Git ya se invoca con `execFileSync` en el generador (`src/infrastructure/fs/FileSystemProjectGenerator.ts:149-157`).
- Dependencias de runtime: ajv, chalk, commander, fs-extra, prompts, yaml (`package.json:34-41`). No hay librería de globs. Los tests viven junto al código (`src/domain/entities/Project.test.ts`) y Jest corre ESM (`jest.config.mjs:4-5`). `node_modules` no está instalado en este checkout.
- Baseline del módulo: `specs/baselines/cli.md`.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/domain/entities/Finding.ts` | `Severity`, `Finding`, `CheckSummary` | RF-9, RF-13, RF-14 |
| `src/domain/entities/CheckConfig.ts` | `CheckConfig`, `FileNamingRule` | RF-4, RF-6..9 |
| `src/domain/ports/RepositoryFiles.ts` | Puerto: raíz del repo y archivos conocidos no ignorados | RF-1, RF-5 |
| `src/domain/ports/PathMatcher.ts` | Puerto: compilar un glob a predicado | RF-6, RF-7 |
| `src/domain/rules/file-naming.ts` | Función pura: regla + archivos + matcher → hallazgos | RF-6, RF-7 |
| `src/application/queries/run-check.ts` | Caso de uso: valida orden, evalúa reglas, ordena, resume y calcula el exit | RF-1, RF-8..11, RF-14 |
| `src/infrastructure/config/CheckConfigLoader.ts` + `check.schema.json` | Lee YAML, valida con AJV, devuelve errores con ruta | RF-2..4, RF-7..9 |
| `src/infrastructure/git/GitRepositoryFiles.ts` | Adaptador del puerto con `git` | RF-1, RF-5 |
| `src/infrastructure/check/PicomatchMatcher.ts` | Adaptador del puerto con `picomatch` | RF-6, RF-7 |
| `src/infrastructure/cli/commands/check/check.ts` | Comando: opciones, formatos texto/JSON, canales, exit | RF-3, RF-10..16 |
| `src/infrastructure/cli/DevBoosterCLI.ts`, `src/main.ts` | Registra `check`, mapea errores de commander a exit 2, `supports check` | RF-15, RF-17 |
| `package.json` | Dependencia `picomatch` y `@types/picomatch`; `check.schema.json` en `files` | — |

## Data model
Config (`.devbooster/config.yaml`, `schema: 1`):
```yaml
schema: 1
rules:
  - id: hooks-naming          # único, kebab-case
    type: file-naming
    severity: blocker         # opcional: blocker | warn | info (por defecto blocker)
    include: ["src/hooks/**"] # obligatorio, no vacío
    exclude: ["**/*.test.ts"] # opcional
    patterns: ["*.hook.ts"]   # obligatorio, no vacío; glob sobre el nombre del archivo
```
Salida JSON: `{"schema":1,"findings":[{"rule","severity","file","line","message","hint"}],"summary":{"blocker":n,"warn":n,"info":n}}`. Sin esquemas grandes: no hay `data-model.md`.

## Algorithms
```
check(options):
  root = files.root(cwd)                          # falla → exit 2 (RF-5)
  raw  = loader.load(options.config ?? root/.devbooster/config.yaml)   # ausente/ilegible → exit 2 (RF-2, RF-3)
  config = validate(raw)                          # acumula TODOS los errores → exit 2, sin evaluar (RF-4)
  list = files.list(root)                         # falla de git → exit 2 (RF-1.F1)
  for rule in config.rules:
    for f in list where match(rule.include, f) and not match(rule.exclude, f):
      if not any(match(p, basename(f)) for p in rule.patterns):
        emit Finding(rule.id, rule.severity, f, line=1, message, hint=patrones aceptados en orden)
  sort by (file, line, rule)                      # RF-14; comparación por código de unidad, sin locale
  exit = any(blocker) ? 1 : 0
```
Los patrones `include`/`exclude` se comparan contra la ruta relativa a la raíz con `/`; los `patterns`, contra el nombre de archivo. `dot: true` para incluir archivos ocultos.

## Contracts
- CLI: `devbooster check [--config <ruta>] [--format text|json]`. Exit 0/1/2. `supports check` imprime `devbooster-supports-v1`.
- Salida de errores (exit 2): texto por la salida de errores, una línea por error con ruta del campo (por ejemplo `rules[2].type: ...`); salida estándar vacía en ambos formatos.
- Nombres de archivo con caracteres de control: en texto se imprimen entre comillas con escapes JSON; en JSON los escapa el serializador.

## Decisions (requieren aprobación del dueño)
- **D1. Dependencia `picomatch` sobre un matcher propio.** Es una librería pequeña y muy usada, sin dependencias propias; escribir y probar un glob propio añade riesgo y no aporta. Alternativa: `fs.glob` de Node, descartada por seguir marcada como experimental en versiones que el paquete debería soportar. Nueva dependencia de runtime: necesita tu visto bueno.
- **D2. Git con `execFileSync` y `-c core.fsmonitor=false`.** Se invoca `git rev-parse --show-toplevel` y `git ls-files -z --cached --others --exclude-standard`. El `-c core.fsmonitor=false` evita que un `.git/config` ajeno ejecute un programa (INV-3, relevante cuando qagate evalúe repos de terceros). Alternativa: leer `.git` a mano, descartada por frágil.
- **D3. Un validador nuevo, sin el respaldo silencioso de `ConfigValidator`.** No se reutiliza el existente porque su esquema es otro y su respaldo contradice RF-4. Reutiliza AJV y `yaml` (constitución, reglas 6 y 9) y un esquema propio `check.schema.json`.
- **D4. Exit 2 para errores de commander solo en `check`.** `runCLI` activa `exitOverride` y, ante un `CommanderError`, usa exit 2 si el primer argumento es `check` y deja el código original (1) en los demás comandos; ayuda y versión siguen en 0. Alternativa: parser propio en `main.ts` como `code`/`git`, descartada porque repetiría el doble registro detectado en el baseline (HW-01 diferido).
- **D5. `rules` vacío es error de config (propuesta).** Un config sin reglas no comprueba nada; pasar en verde contradice "nunca pasar en silencio". Es una decisión de comportamiento que la spec no fija: si no la compartes, se vuelve pregunta a la spec.
- **D6. "Patrón inválido" (RF-7.F1) significa: vacío, absoluto, con segmento `..` o con caracteres de control.** `picomatch` no rechaza sintaxis dudosa, por lo que se define aquí qué es inválido; el mismo criterio sirve a `include` y `patterns`.

## Constitution
Cumple 1 (puertos en `domain/ports`), 2 (sufijo `.js`), 3 (se registra en commander como el resto; no se intercepta), 6 (AJV) y 9 (`yaml`). No toca la ruta crítica del generador. Sin violaciones.

## Test strategy
Todos automatizados con Jest ESM junto al código, sin red. Los de integración usan un repo Git temporal.
| Escenarios | Nivel | Notas |
|---|---|---|
| RF-6, RF-7, RF-9 (reglas y severidad) | unit | función pura con matcher real de `picomatch` |
| RF-1.H1/E2, RF-8, RF-10, RF-11, RF-14 | unit del caso de uso | puertos falsos inyectados |
| RF-2, RF-3, RF-4, RF-7.F1, RF-8.F1, RF-9.F1, RF-4.S1 | unit/integration del loader | archivos YAML temporales |
| RF-1.E1/F1/S1, RF-5 | integration | repo Git temporal real; enlace simbólico fuera del repo |
| RF-12, RF-13, RF-15, RF-16, RF-6.S1, RF-13.S1 | integration del comando | `executeCheck(options, ports, io)` con salidas inyectadas, sin proceso real |
| RF-17 | integration | función de `supports` |
| NFR-1 | manual | humo con 10 000 archivos; se registra el tiempo |
Testabilidad: el comando recibe `io` (salida y errores) y devuelve el exit code, sin tocar `process`; el reloj no interviene.

## Risks and cross-layer
- **Ejecución de código ajeno por Git (INV-3):** mitigado por D2. Check: test unitario de los argumentos de git que exige `core.fsmonitor=false` (B3).
- **Dos registros de comandos:** `check` se registra solo en commander (D4); no se añade a la intercepción de `main.ts:14-15`. Check: el test de comando cubre el mapeo a exit 2 y el de `supports` el handshake (B4).
- **`supports` solo conoce helpers bash (`run-helper.ts:12-14`):** `check` es un comando integrado; se amplía la condición de `main.ts:10` sin tocar `supportsHelper`. Check: RF-17.E1/F1 (B4).
- **Cambio de exit code global por `exitOverride`:** limitado a `check`. Check: test de que `create` conserva el exit 1 ante opción inválida (B4, regresión).
- **Orden dependiente del idioma:** comparación por unidades de código. Check: RF-14.F1 (B1).
- **Sin `node_modules` en este checkout:** los tests no pueden correr hasta que el dueño ejecute la instalación; queda pendiente, no verde.
