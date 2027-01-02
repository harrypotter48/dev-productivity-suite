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

## Evidencia de B1 (2027-01-02, macOS)
- `yarn test src`: 95 suites pasan y 1 omitida. `yarn build` y `yarn lint`: sin errores.
- trace, frozen y scenarios: PASS.
- Revisión QA/seguridad: 2 medios y 4 bajos. Corregidos los medios (blob gigante, test de subcarpeta) y HEAD colgante, token en la URL e interrupción al borrar la descarga (esta última sin test).
- Revisión de arquitectura: 1 medio (exclusión de `node_modules` en el adaptador), corregido.
- Abierto: RF-7.S1 no distingue si Git pudo preguntar (corre sin terminal); un origen con token escrito a mano en el registro se mostraría; el test de 300 KB no cubre un blob de cientos de MB.
- Sin probar: Linux (CI del PR), Windows, SSH real. No se ha ejecutado contra el monorepo de GitHub.
