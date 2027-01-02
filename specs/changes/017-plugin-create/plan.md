# Technical plan — 017-plugin-create

## Current context
- Los comandos `plugin …` se registran en `src/infrastructure/cli/commands/plugin/plugin.ts`; `attempt` traduce `PluginError` a código de salida.
- `install-plugin.ts` ya copia (`fromFolder`), construye y comprueba (`checkResult`, `checkLinks`, `checkEntry`), pero dentro del almacén de plugins instalados y con registro.
- `FileSystemPluginOperations.run` junta cerrojo, límite de 10 minutos e interrupción.
- Puertos reutilizables: `PluginSource`, `PluginBuilder`, `PluginContract` (`src/domain/ports/`).

## Structure by layer / module
| Layer / module | Change | RFs covered |
|---|---|---|
| `plugin-template/` (nuevo, en `files` de `package.json`) | Archivos del plugin generado | RF-5 |
| `src/domain/ports/PluginScaffold.ts` + `src/infrastructure/plugins/FileSystemPluginScaffold.ts` | Escribir la plantilla en el destino sin pisar nada | RF-1, RF-4, RF-6 |
| `src/application/mutations/create-plugin.ts` | Validar nombre y argumentos, crear | RF-1 a RF-4 |
| `src/application/queries/test-plugin.ts` | Copiar a un temporal, construir, comprobar, borrar | RF-7 a RF-10 |
| `src/application/plugin-checks.ts` (nuevo) | `checkResult`, `checkLinks` y `checkEntry`, movidos desde `install-plugin.ts` para usarlos en los dos | RF-7, RF-9 |
| `src/infrastructure/plugins/limited.ts` (nuevo) | Límite de tiempo e interrupción, sacados de `FileSystemPluginOperations` | RF-10 |
| `commands/plugin/plugin.ts` | Subcomandos `create` y `test` | RF-2, RF-7 |
| `README.md` | Cómo crear y comprobar (en inglés) | — |

## Data model
Ningún cambio en el registro ni en el manifiesto. La plantilla:

```text
<nombre>/
  devbooster-plugin.json   entry dist/main.js · build npm install, npm run build · comando "hello"
  package.json             type module · scripts build y test · devDependencies typescript, @types/node
  tsconfig.json
  gitignore → .gitignore   node_modules, dist
  README.md
  src/main.ts              lee la petición por stdin y responde en stdout
  src/hello.ts             comando de ejemplo: devuelve sus argumentos
  src/hello.test.ts        node:test
```
`__NAME__` se sustituye por el nombre. `gitignore` va sin punto porque npm no empaqueta `.gitignore`.

## Algorithms
- `create`: validar nombre (formato y reservado) y `--path` → destino = `path/nombre` → `lstat`: se admite si no existe o es una carpeta vacía que no es un enlace → escribir la plantilla en un temporal hermano → `rename` al destino. Si algo falla, borrar el temporal y las carpetas que este comando creó.
- `test`: carpeta real → leer y validar el manifiesto → rechazar nombre reservado → temporal en `os.tmpdir()` → copiar el repositorio si hay construcción y repositorio, o la carpeta → construir → mismas comprobaciones que al instalar → borrar el temporal siempre.

## Contracts
- `devbooster plugin create <nombre> --path <carpeta>`: 0, 1 o 2.
- `devbooster plugin test <carpeta>`: 0, 1, 2 o 128+señal.
- El contrato de plugins (protocolo 1) no cambia.

## Decisions
- `npm` en el plugin generado, no `yarn`: viene con Node y funciona en una carpeta nueva de un monorepo que no esté declarada como workspace.
- `node:test`, no Jest: menos dependencias y sin configuración.
- Carpeta `plugin-template/` propia, no `templates/`: esa la lista `create project`.
- `test` no toma el cerrojo ni usa el almacén: no cambia los plugins instalados.
- `test` rechaza con código 2 un nombre reservado, porque no se podría instalar.

## Constitution
Principios 1, 2, 3 y 8 se cumplen. Principio 7: `create` solo escribe en un destino inexistente o vacío. No se toca la ruta crítica del generador de proyectos.

## Test strategy
- Reutilizar `src/test-support/016-plugin-harness.ts` sin cambiarlo; archivos `src/__tests__/017-*.test.ts`.
- La construcción real de la plantilla (`npm install`) necesita red. Los tests de RF-5.H1, E1 y F1 compilan la plantilla con el `typescript` del repositorio y sin descargar; la construcción con `npm` queda para la demostración manual. Es un hueco declarado.
- El resto, integración con carpetas temporales y construcciones de ejemplo sin red.

## Risks and cross-layer
- Mover las comprobaciones de `install-plugin.ts`: regresión con `yarn test src/__tests__/016-`.
- Sacar el límite de `FileSystemPluginOperations`: mismos tests (`016-limits`, `016-review-signals`).
- `package.json` `files`: comprobar que `plugin-template/` entra en el paquete.
- `tsc`, lint y Jest no deben recoger `plugin-template/`.
