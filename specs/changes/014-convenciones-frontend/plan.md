# Technical plan — 014-convenciones-frontend

## Current context
- Los presets son datos en `src/infrastructure/presets/builtin.ts`; `next` y `react` exigen componentes en `src/components/` (`component-names`, `layers`).
- El proyecto nuevo se compone en `src/infrastructure/fs/plan-project-files.ts` y escribe `.devbooster/config.yaml` sin `version`.
- `ConfigResolver.parseConfig` ya valida `version` (solo en la raíz) y falla si la versión que corre no la cumple. `run` no lo usa: lee `cwd` con `load-run-config.ts`.
- `src/main.ts` despacha los comandos.
- Las versiones instaladas viven en `~/.dev-productivity-suite/releases/<commit>/` (`package.json` y `dist/main.js`), escritas por `lib/devbooster.sh` de rigorkit con un `mv` después de verificarlas.

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `src/infrastructure/presets/builtin.ts` | reglas de disposición para `next` y `react`; `nest` no cambia | RF-3..RF-9 |
| `templates/{next,react}`, `addons/jest` | interfaz bajo `src/presentation/` | RF-1, RF-2 |
| `src/application/mutations/create-project.ts` | decide si se fija la versión y avisa | RF-10, RF-16 |
| `src/infrastructure/fs/plan-project-files.ts` (+ puerto `ProjectGenerator`) | escribe `version` | RF-10, RF-16 |
| `src/infrastructure/git/GitProjectInitializer.ts` | `isInsideRepository` admite una carpeta que aún no existe | RF-16 |
| `src/domain/rules/version.ts` | comparar versiones y versión base de un rango | RF-14 |
| `src/domain/project/pinned-version.ts` (nuevo) | elegir: invocada, instalada o ninguna | RF-12..RF-14 |
| `src/infrastructure/version/installed-releases.ts` (nuevo) | listar versiones instaladas | RF-11, RF-12 |
| `src/infrastructure/version/run-pinned-version.ts` (nuevo) | leer el pin, elegir y ejecutar | RF-11..RF-15 |
| `src/main.ts` | llamar al anterior antes de cargar la CLI | RF-11 |

## Data model
None.

## Algorithms
```
runPinnedVersion(args, ctx):
  si args[0] no es check|run|config|explain|test-rules → undefined
  archivo = --config (check, config, test-rules) o <raíz git, o cwd>/.devbooster/config.yaml
  si no se lee, no es YAML válido u objeto, o no tiene `version` → undefined   (la invocada informa como hoy)
  si `version` no es un rango admitido → mensaje con el valor, 2
  elegir(rango, invocada, instaladas): invocada si cumple; si no, la más alta que cumpla; si no, ninguna
  ninguna → mensaje con versión y `rigorkit update --devbooster-version <base>`, 2
  instalada → node <release>/dist/main.js args (sin shell, stdio heredado) → su código
```

## Contracts
- `.devbooster/config.yaml`: el generado pasa a llevar `version: X.Y.Z`. La clave ya existía.
- Instalación (la escribe rigorkit): `releases/<40 hex>/package.json` con `name: devbooster` y `version`, y `dist/main.js`.
- Entre versiones: `node dist/main.js <args>`, el mismo contrato que usa el lanzador de rigorkit.

## Decisions
- Proceso aparte sobre `import()` del `main.js` instalado: el contrato es la línea de comandos, no la forma interna de otra versión.
- Solo cuentan las carpetas de `releases/`; se ignoran enlaces simbólicos, nombres que no son un commit y un `HOME` relativo (INV-2).
- La versión se elige en `main`, no en `ConfigResolver`: `run` y `explain` no pasan por él.
- Se buscan carpetas de `releases/` sin leer el archivo `tags` de rigorkit: la carpeta solo aparece después de verificada.
- Carpetas prohibidas y nombres de carpeta con `file-naming` y un patrón que no casa con nada (INV-3), sobre un tipo de regla nuevo.
- El pin se decide mirando la carpeta padre: un destino que es la raíz de su propio repositorio sí se fija.
- Se conservan los ids `layers` y `component-names`; `component-names` pasa a exigir PascalCase en las carpetas.

## Constitution
None.

## Test strategy
- `src/__tests__/014-conventions.test.ts`: plantillas y presets reales sobre archivos virtuales; RF-2.F1 con un repositorio real y salida de compilación.
- `src/__tests__/014-pinned-version.test.ts`: versiones instaladas falsas en un `HOME` temporal, repositorios Git temporales, procesos reales.
- Manual, al verificar: `next` y `react` generados instalan, pasan sus tareas y `check`; la CLI compilada delega de verdad en una versión instalada; tiempo añadido frente a 200 ms.

## Risks and cross-layer
- Una versión instalada anterior no conoce las reglas nuevas: un desarrollo sin publicar fija `1.4.0`, la misma que la release actual. Se resuelve al publicar 2.0.0 con 013 y 014 (B2).
- Instalar con rigorkit una versión anterior reapunta el lanzador; desde 2.0.0 la anterior delega en la que pida cada proyecto.
- Los tests de la 013 fijan `src/components/` (`013-templates.test.ts`, casos de violaciones): `test(amend)` en B1.
- `create-project.test.ts` RF-21.E1 exige cero avisos sin checks dentro de un repositorio (B2).
