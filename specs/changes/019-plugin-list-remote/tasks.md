# Tasks 019 — `plugin list-remote`

## B1 — Listar lo que ofrece un repositorio (RF-1 a RF-11, INV-1 a INV-3)
HOW
- `PluginDownload.manifestFolders()`: carpetas de `HEAD` con `devbooster-plugin.json` (`git ls-tree -r -z`), sin `node_modules`; un enlace se marca y no se lee. Sin `HEAD`, ninguna.
- `download()` crea la carpeta de datos antes de usarla como carpeta de Git: sin plugins instalados no existe.
- `application/queries/list-remote-plugins.ts`: un `operations.limited` y un `source.scratch` por repositorio; un fallo se anota y sigue; una interrupción corta.
- `domain/plugins/source.ts`: comprobar URL (forma Git, transporte admitido, sin credenciales) antes de ejecutar Git.
- CLI: `plugin list-remote [url] [--json]`; todo texto pasa por `printable`.
- README: el comando.

Tasks
- T1 tests `src/__tests__/019-plugin-list-remote.test.ts` en rojo.
- T2 implementación. T3 README.

Done when: todos los escenarios no n/a tienen test y pasan; `yarn test src`, build, lint, trace, frozen y scenarios en verde.
Preserve: `install` y `update` desde Git (016), `plugin list`.
