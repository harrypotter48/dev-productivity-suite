# Technical plan — 013-plantillas-minimas

## Current context
- CLI: `src/infrastructure/cli/commands/create/project.ts` carga el archivo, pregunta (`InteractiveConfigService.ts`) y llama a `createProject`.
- Caso de uso: `src/application/mutations/create-project.ts` elige addons (`eslint`, `prettier`, `github-actions`).
- Escritura: `src/infrastructure/fs/FileSystemProjectGenerator.ts` copia la plantilla, escribe addons, reemplaza `{{projectName}}` en tres rutas, escribe testing/deploy a mano y ejecuta Git heredando el entorno. No deshace nada.
- Composición: `plan-project-files.ts` ya detecta choques entre plantilla y addons. Se reutiliza.
- Presets: `src/infrastructure/presets/builtin.ts` (`react`, `react-next`, `react-vite`, `cdk`), consumidos por `ConfigResolver.ts:289-296`.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/domain/project/options.ts` (nuevo) | Normaliza la configuración: valores por defecto, opciones retiradas, todos los errores juntos | RF-2, RF-8, RF-9, RF-10, RF-11, RF-24 |
| `src/domain/project/name.ts` (nuevo) | Nombre desde el destino y su validación | RF-12, RF-13, RF-14 |
| `src/domain/project/next-steps.ts` (nuevo) | Comandos finales y entrecomillado POSIX | RF-18, RF-23, RF-27 |
| `src/domain/ports/GitInitializer.ts` (nuevo), `ProjectGenerator.ts` | Git sale del generador; el generador recibe `AbortSignal` | RF-16, RF-17, RF-20 |
| `src/application/mutations/create-project.ts` | Orquesta: normalizar, componer, escribir, Git, avisos | RF-1, RF-17, RF-21, RF-27 |
| `src/infrastructure/fs/plan-project-files.ts` | Devuelve todos los archivos ya renderizados, incluida la config de DevBooster | RF-4, RF-5, RF-9, RF-25 |
| `src/infrastructure/fs/FileSystemProjectGenerator.ts` | Solo escribe, con registro de lo creado y deshacer | RF-15, RF-16, RF-20 |
| `src/infrastructure/git/GitProjectInitializer.ts` (nuevo) | Git asíncrono con entorno limpio | RF-10, RF-17, RF-21, RF-22 |
| `src/infrastructure/cli/**` | Preguntas, cancelación, señales, mensajes; `validate` usa la misma normalización | RF-8, RF-11, RF-20, RF-24 |
| `templates/{next,react,nest}`, `addons/{eslint,prettier,jest,checks}` | Contenido generado; se quitan `react-next`, `react-vite`, `react` actual y `github-actions` | RF-1, RF-3, RF-4, RF-6, RF-7, RF-9 |
| `src/infrastructure/presets/builtin.ts` | Presets `next`, `react`, `nest` | RF-19, RF-26 |
| `booster.schema.json` | Secciones y `projectName` opcionales; añade `typecheck` y `checks` | RF-8, RF-11 |
| `.github/workflows/templates.yml`, `src/__tests__/013-runtime.test.ts` (nuevos) | Matriz de 21 proyectos | RF-3, RF-6, RF-7, RF-25 |

## Data model
Archivo de configuración. Todo salvo `template` es opcional y lo omitido queda activado.

```yaml
projectName: tienda          # el del destino manda
template: next               # next | react | nest
sections:
  linting: { enabled: true, tools: [eslint, prettier] }
  testing: { enabled: true, framework: jest }
  typecheck: { enabled: true }
  checks: { enabled: true }
  git: { init: true, firstCommitMessage: "..." }
  cicd: { enabled: false }   # solo se acepta desactivada
  deploy: { enabled: false } # solo se acepta desactivada
```

## Algorithms
Escritura con deshacer:
```
validar destino (lstat; inexistente o directorio vacío)
files = planProjectFiles(...)            # todo en memoria antes de tocar disco
creados = []
por cada ruta: si signal abortada -> fallar
  crear directorios que falten (anotar cada uno) ; escribir con flag wx ; anotar
ante error o aborto: borrar archivos anotados, luego rmdir de directorios anotados (solo vacíos),
  informar lo que no se pudo borrar. Nunca borrado recursivo.
```
Git: buscar repositorio exterior (`rev-parse --show-toplevel` desde el ancestro existente más cercano); si hay, omitir y avisar. Si no: `init`, `add`, `commit`, sin stdin y con límite de 60 s. El entorno se pasa sin `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`, `GIT_COMMON_DIR` ni `GIT_NAMESPACE`.

## Contracts
Presets (todas las reglas `blocker`, con sus casos `tests`, excluyendo archivos de test):

| Regla | `next` | `react` | `nest` |
|---|---|---|---|
| `folder-structure` | `app` con `layout.tsx` y `page.tsx`; `src` con `config` | `src` con `main.tsx` y `config` | `src` con `main.ts`, `app.module.ts`, `config`, `health` |
| `file-naming` | `src/components/**`: PascalCase `.tsx` | igual | `src/health/**`: `*.{controller,module,service}.ts` |
| `import-boundaries` | `src/lib` y `src/config` no importan `app` ni componentes | igual con `src/App.tsx` | `src/config` no importa módulos de dominio |
| `forbidden-code` | `process.env.*` fuera de `src/config` | `import.meta.env.*` fuera de `src/config` | `process.env.*` fuera de `src/config` |
| `required-code` | `app/layout.tsx` importa `./globals.css` | `src/main.tsx` importa `./index.css` | `*.module.ts` importa `@nestjs/common` |
| `env-declared`, `env-secrets` | manifiesto `config/env-manifest.txt`, ejemplo `.env.example` | igual, con `readers: [env]` | igual |

`react`: `src/config` lee cada variable como `env("VITE_X", import.meta.env.VITE_X)`, así `env-declared` la detecta y Vite la sustituye al compilar.

Config generada `.devbooster/config.yaml`: `schema: 1`, `extends: devbooster:<plantilla>` (solo con checks) y `run` con las tareas activas (`yarn <tarea>`).

## Decisions
- Componer con addons existentes frente a `if` en el generador: una sola vía para cada opción y sin efecto parcial.
- `compose: compose.yaml` como valor de relleno en las reglas `env-*`: el esquema lo exige, pero `env-declared` y `env-secrets` no lo leen. Alternativa descartada: hacerlo opcional (cambia `check`, INV-4).
- `yarn.lock` vacío en cada proyecto: hace que sea su propio proyecto Yarn aunque esté dentro de otro. El CI instala con `--no-immutable`.
- `.gitignore` se guarda como `_gitignore` en la plantilla: npm no empaqueta `.gitignore`.
- Ruta de salud: `GET /health` → `{ "status": "ok" }`.
- Jest en las tres (decisión del dueño); ESLint 9 flat.
- Versiones mayores: Node 22, Yarn 4, TypeScript 5.9, Next 16, React 19, Vite 7, Nest 11, Jest 30, Prettier 3. Las exactas se fijan al construir y las valida la matriz.
- Publicar como versión mayor (2.0.0): se retiran plantillas y presets.
- Precedente: vault `decisions/2026-11-29 Reglas mecánicas en DevBooster, qagate como gate` (borrador): la convención que genera es la que comprueba `check`.

## Constitution
Cumple: puertos en `domain/ports`, ESM con `.js`, AJV, `yaml`, destino no vacío. La regla 7 y el path crítico citan `FileSystemProjectGenerator.ts`; Git pasa a `GitProjectInitializer.ts`, que hereda la criticidad (actualizar la tabla al archivar, con tu aprobación).

## Test strategy
| Escenarios | Nivel | Dónde |
|---|---|---|
| RF-2, 8, 9, 11–14, 18, 23, 24, 27 | unit | `src/domain/project/*.test.ts` |
| RF-15, 16, 20 | integration en carpeta temporal; fallo y señal inyectados por el puerto | `src/infrastructure/fs/*.test.ts` |
| RF-10, 17, 21, 22 | integration con Git real en carpeta temporal y `HOME` aislado | `src/infrastructure/git/*.test.ts` |
| RF-1, 4, 5 | integration sobre plantillas reales | `src/__tests__/013-templates.test.ts` |
| RF-19, 26 | unit con archivos virtuales | `src/infrastructure/presets/presets.test.ts` |
| RF-3, 6, 7, 25 | e2e: solo con `DEVBOOSTER_E2E=1`, en la matriz del CI | `src/__tests__/013-runtime.test.ts` |

## Risks and cross-layer
- Tests congelados que cambian: `src/infrastructure/config/ConfigResolver.test.ts:79-185` y `src/application/queries/run-check.scopes.test.ts:160-198`. Requieren `test(amend)` aprobado.
- Consumidores de nombres viejos: `README.md:138,212-233`, `specs/capabilities/check/spec.md:225`, `FileSystemTemplateRepository.ts:46` (`basic-web`), `booster.schema.json` (enum).
- rigorkit no usa `create`; sí `check`, `run`, `code` y `git`, que no cambian (INV-4).
- Path crítico: test de destino no vacío antes de tocar el generador.
- Dependencias nuevas generadas: revisión de seguridad por bloque; la compatibilidad solo se demuestra con la matriz.
