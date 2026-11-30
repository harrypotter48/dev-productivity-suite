# Technical plan — 004-check-integrated-rules

## Current context
- El despacho por tipo está en `src/domain/rules/index.ts` (un `case` por tipo, el último en `:25`) y el contexto de ejecución en `src/domain/rules/context.ts`: lee y analiza cada archivo una vez (`analyze`, `:70`) y registra un único `parse-error` por archivo (`:29`). Solo sabe leer archivos de código; no hay lectura de texto arbitrario ni de YAML.
- Los hechos de código (`CodeFacts`, `src/domain/ports/CodeAnalyzer.ts:15`) cubren directivas, llamadas, `new`, accesos, exports e imports; no incluyen desestructuración de `process.env`, llamadas con argumento literal ni valores literales exportados. El analizador recorre el AST en una pasada (`src/infrastructure/check/TypeScriptCodeAnalyzer.ts:89`).
- El lector confina al repo, rechaza enlaces simbólicos que salen y limita a 2 MiB (`src/infrastructure/fs/ConfinedFileReader.ts:6`, `:17`).
- El loader lee el YAML con `yaml.parse(text)` (`src/infrastructure/config/CheckConfigLoader.ts:247`); la declaración ambiente de `yaml` en `src/types/global.d.ts` solo admite `parse(text)` y `stringify`.
- `main.ts` cablea el analizador en `src/main.ts:72`.
- Comportamiento de partida (qagate): `workspace-dependencies-plugin.ts`, `environment-manifest-plugin.ts`, `scan-files.ts`, `scan-source.ts` y los dos `.spec.ts`, en `testpulse/packages/server/src/infrastructure/plugins/`.
- Baseline y capability: `specs/baselines/cli.md`, `specs/capabilities/check/spec.md`; constitución: puertos en `src/domain/ports`, sufijo `.js`, AJV y `yaml` para validar y leer.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/domain/entities/CheckConfig.ts` | `EnvConfig` compartido y cinco reglas nuevas: `WorkspaceDepsRule`, `EnvDeclaredRule`, `EnvMirrorRule`, `EnvDeliveryRule`, `EnvSecretsRule` | RF-17, RF-18 |
| `src/domain/ports/CodeAnalyzer.ts`, `src/infrastructure/check/TypeScriptCodeAnalyzer.ts` | Hechos opcionales: `envDestructures`, `stringCalls`, `exportedLiterals` | RF-7, RF-10 |
| `src/domain/ports/ComposeReader.ts` | Puerto: servicios de un Compose (nombres de variables de `environment` y si hay `env_file` no vacío) | RF-12, RF-14 |
| `src/infrastructure/check/YamlComposeReader.ts` | Adaptador con `yaml` (mezclas, anclas con tope, errores sin texto) | RF-12, RF-14 |
| `src/domain/rules/context.ts` | `readFile(file)` que exige que el archivo esté en la lista de Git y convierte cualquier fallo en un error con archivo y motivo; `compose(file)` | RF-16 |
| `src/domain/rules/env/manifest.ts`, `env/example.ts` | Funciones puras: parseo del manifiesto (filas, problemas por línea) y de los valores del ejemplo | RF-9, RF-13, RF-15 |
| `src/domain/rules/workspace-deps.ts` | Regla `workspace-deps` | RF-1..RF-6 |
| `src/domain/rules/env-declared.ts`, `env-mirror.ts`, `env-delivery.ts`, `env-secrets.ts` | Las cuatro reglas `env-*` | RF-7..RF-15 |
| `src/domain/rules/index.ts` | Cinco `case` nuevos | RF-18 |
| `check.schema.json`, `src/infrastructure/config/CheckConfigLoader.ts` | Ramas `if/then` de los cinco tipos (las cuatro `env-*` comparten fragmento), validación de rutas seguras, columnas y entornos, normalización y claves de mezcla YAML | RF-17, RF-11.H1 |
| `src/infrastructure/cli/commands/check/check.ts`, `src/main.ts` | `compose?` en `CheckCommandPorts` y cableado | RF-12 |

## Data model
```yaml
- id: ws-deps
  type: workspace-deps
  packageGroups: ["apps", "libs"]        # obligatorio, no vacío
  internalPrefixes: ["@acme/"]           # opcional, por defecto []
  sourceDirs: ["src", "app"]             # opcional, por defecto ["src", "app"]
  excludeDirs: ["node_modules", ...]     # opcional, por defecto node_modules .git .next .turbo dist build coverage

- id: env-declared                       # env-mirror, env-delivery y env-secrets aceptan las mismas claves
  type: env-declared
  manifest: config/variables.txt         # obligatorio
  columns: [name, application, required, phase, secret, placeholders, service, aliases]   # incluye las seis obligatorias
  delimiter: "|"                         # opcional, un carácter
  applicationValues: [api, web]          # opcional; exige la columna application
  sourceDirs: ["src"]                    # obligatorio
  readers: ["settings.get"]              # opcional
  excludeDirs: [...]                     # por defecto las de workspace-deps + __tests__ test tests fixtures e2e
  environments:                          # obligatorio, no vacío
    - { name: qa, compose: qa.yml, example: .env.qa.example, aliasesColumn: aliases, services: { api: backend-qa }, allowEnvFile: false }
  placeholderPrefixes: ["CHANGE_THIS", "your-"]
  detectSecretLikeValues: true
  mirror: { file: generated.ts, exportName: VARIABLES }   # obligatorio solo en env-mirror
```
Otros hechos opcionales de `CodeFacts`: `envDestructures[{name,line}]`, `stringCalls[{name,arg,line}]` (llamadas con primer argumento de texto fijo) y `exportedLiterals[{name,text}]` (exports de nivel superior con valor de texto literal). Servicio de Compose: `{ envKeys: string[], hasEnvFile: boolean }`. Sin `data-model.md`: el esquema vive en `check.schema.json`.

## Algorithms
```
workspace-deps(rule):
  paquetes = para cada grupo: subdirectorios directos con package.json en la lista de Git
             (grupo sin ningún archivo listado -> error; sin paquetes -> error)
  cada package.json: JSON.parse + name de texto no vacío, o error con el archivo
  nombres = conjunto de name; para cada paquete:
    declaradas = claves de dependencies, devDependencies, peerDependencies, optionalDependencies
    archivos = listados bajo paquete/sourceDir (si existe), analizables, no .d.ts, sin carpeta o nombre en excludeDirs
    para cada import (ctx.analyze -> facts.imports): nombre de paquete (@a/b o primer segmento)
      interno = nombres.has(nombre) o texto empieza por algún internalPrefix
      si interno y nombre != propio y no declarado y no reportado -> hallazgo (archivo, línea del primer import)

env-declared: manifiesto = ctx.readFile(manifest) ; parseManifest(texto) -> entradas válidas + problemas (línea, mensaje sin valores)
  hallazgos de problemas (archivo = manifiesto) ; archivos de sourceDirs (error si el directorio no existe) sin .d.ts,
  sin .spec./.test., sin excludeDirs: lecturas = members que empiezan por "process.env." con nombre en MAYÚSCULAS
  + envDestructures + stringCalls cuyo name está en readers y arg en MAYÚSCULAS ; no declaradas -> hallazgo una vez por archivo y variable
env-mirror: texto del manifiesto vs exportedLiterals[exportName] (saltos \r\n normalizados) ; ausente o distinto -> hallazgo línea 1
env-delivery: por entorno: servicios = ctx.compose(compose) ; para cada entrada requerida (all o el entorno), fase != build:
  si tiene servicio: mapeo faltante -> error ; servicio sin la clave (y sin env_file permitido y no vacío) -> hallazgo (compose, 1)
  ejemplo: alias o nombre ausente de los nombres del ejemplo -> hallazgo (ejemplo, 1)
env-secrets: por entorno con ejemplo: valores del ejemplo; vacío o prefijo -> omitir ; variable secreta (o alias) sin marcador conocido,
  o parece un secreto real (>= 32, solo caracteres de token, letras y dígitos) -> hallazgo (ejemplo, línea del valor) sin el valor
```
Los hallazgos sin línea propia llevan línea 1. Mensajes en español; ningún mensaje, hint ni error incluye valores de filas, variables secretas ni texto del Compose.

## Contracts
- Config y hallazgo como en Data model; los hallazgos usan `message`/`hint`/`adr`/`severity` de la regla con mensajes por defecto en español (por ejemplo `La dependencia del workspace <paquete> se importa pero no está declarada en <dir>/package.json`, `La variable <X> se lee pero no está declarada en <manifiesto>`, `<X> es obligatoria en <entorno> pero no llega al servicio <servicio>`, `El valor de ejemplo de <X> puede ser un secreto real; usa un marcador`).
- Puerto: `ComposeReader.services(root, file) → Record<serviceName, {envKeys, hasEnvFile}>`; rechaza con un mensaje que no incluye el texto del archivo.
- Errores (exit 2): archivo no listado por Git, ilegible, fuera del repo o mayor de 2 MiB; Compose ilegible; mapeo de servicio faltante; sin paquetes; grupo o `sourceDirs` inexistente; `package.json` inválido.

## Decisions (requieren aprobación del dueño)
- **D1. Hechos opcionales en `CodeFacts`** (`envDestructures`, `stringCalls`, `exportedLiterals`), calculados en la misma pasada del AST. Las lecturas `process.env.X` y `process.env["X"]` salen de los `members` que ya existen. Opcionales para no romper los tests de 003.
- **D2. Puerto `ComposeReader` con `yaml` en infraestructura**, con claves de mezcla y tope de alias, y errores genéricos sin el texto del archivo (INV-6). Alternativa: parsear el Compose en el dominio, descartada porque obliga a importar una librería.
- **D3. Parseo del manifiesto, del ejemplo y de `package.json` en el dominio** como funciones puras (JSON integrado y texto plano), sin dependencias nuevas.
- **D4. `ctx.readFile` exige que el archivo esté en la lista de Git** y convierte cualquier fallo en un error con archivo y motivo, que `executeCheck` ya traduce a exit 2 (RF-16). Un archivo ignorado por Git cuenta como faltante.
- **D5. Claves de mezcla YAML (`<<`) activadas** con `merge: true` al leer el config y el Compose. La declaración ambiente de `yaml` no admite opciones, así que se usa un tipo mínimo propio en el loader (sin tocar `src/types/global.d.ts`, que tiene cambios sin commit del formateo previo).
- **D6. Un fragmento de esquema compartido** para las cuatro reglas `env-*` (mismas claves, `additionalProperties: false`), con `mirror` obligatorio solo en `env-mirror`, como pide la interpretación (b) de la spec.
- **D7. Mensajes en español y paridad por archivo, línea y condición.** Cada caso de los `.spec.ts` de qagate se porta como test con los mismos archivos de ejemplo y se compara el archivo y la línea; el texto no se compara.
- **D8. Se mantiene el límite de 2 MiB** del lector confinado (interpretación (d)).
- **D9. Los paquetes se descubren con la lista de archivos de Git** (interpretación (a)): un grupo sin ningún archivo listado es un error, y un subdirectorio sin `package.json` se omite.
- **D10. `sourceDirs` de `env-declared` debe existir** (al menos un archivo listado debajo); en `workspace-deps` los `sourceDirs` ausentes de un paquete se omiten, como en qagate.

## Constitution
Cumple 1 (puertos en `domain/ports`; `yaml` y el sistema de archivos solo en infraestructura), 2, 6 y 9. Sin violaciones.

## Test strategy
Jest ESM junto al código, sin red; cada escenario tiene un test con su ID y, cuando existe, el caso de qagate portado.
| Escenarios | Nivel | Notas |
|---|---|---|
| RF-1..RF-6 (workspace-deps), RF-7..RF-15 (env-*) | unit | listas de archivos y lector falsos; analizador falso con hechos; `ComposeReader` falso |
| RF-7, RF-8, RF-10 (hechos) | integration | `TypeScriptCodeAnalyzer` con el código de los tests de qagate |
| RF-12, RF-14 | integration | `YamlComposeReader` con anclas, mezclas, formato de flujo y Compose roto |
| RF-9.S1, RF-14.S1, RF-15.S1 | integration | la salida (texto y JSON) no contiene valores secretos ni texto del Compose |
| RF-16 | integration | repo temporal real con archivo ignorado, borrado, ilegible y enlace simbólico |
| RF-17, RF-18, RF-11.H1 | integration del loader | YAML temporales, incluidas las anclas con `<<` |
| NFR-1 | manual | humo con 2 000 archivos TypeScript |
Testabilidad: las reglas reciben la lista de archivos, el lector, el analizador y el lector de Compose como puertos, así que se prueban sin disco ni `typescript`.

## Risks and cross-layer
- **Regresión de las reglas de 002 y 003 por tocar `CodeFacts` y el contexto:** campos opcionales y `readFile` nuevo sin cambiar `analyze`. Check: la suite completa de 23 suites (B2).
- **Fuga de secretos por mensajes de error o salida (INV-6):** los mensajes solo llevan nombres de variables y rutas. Check: RF-9.S1, RF-14.S1, RF-15.S1 (B4, B5).
- **Ejecución o interpretación del espejo (INV-3):** solo se lee el literal por AST. Check: RF-10.S1 (B5).
- **Claves de mezcla `<<` en todos los configs (interpretación (e)):** un config existente con una clave `<<` cambiaría de significado; es improbable porque `additionalProperties: false` ya la rechazaba. Check: RF-17.E1 (B1).
- **Falsos positivos por la paridad parcial de `readers`:** los lectores se comparan por el texto escrito (`this.settings.getOrThrow`), igual que en qagate. Check: RF-7.H1 y RF-8.H1 (B4).
- **Dependencia del orden de lectura de archivos del Compose y del manifiesto:** una lectura por entorno, sin caché global. Check: RF-12.* y RF-13.* (B5).
