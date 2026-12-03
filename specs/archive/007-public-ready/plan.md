# Plan técnico — 007-public-ready
## Contexto actual
- `README.md` (239 líneas, español, con emojis) describe solo el generador de proyectos; contiene `git clone <repository-url>` y `cd devbooster`. No menciona `check`. La licencia es MIT (`LICENSE`).
- `package.json` no tiene `repository`, `homepage` ni `bugs`; tiene `"packageManager": "yarn@4.9.2"` (corepack), `bin: ./dist/main.js`, scripts `build`, `test`, `lint` (el lint falla en la base) y la dependencia `yaml`.
- No hay `.github/`. `main` está sincronizado con `origin` y el último tag es `v1.1.0` (commit `a45b466`).
- Jest ESM con `roots: src` y `testMatch` en `**/__tests__/**/*.ts` (`jest.config.mjs`); los caminos de tests congelados de la constitución son `src/**/__tests__/**`.
- Los commits del repositorio ya siguen el formato semántico (`feat(006): …`, `fix(006): …`, `docs(006): …`, `test(amend): …`, `chore: …`); release-please los leerá tal cual.
- rigorkit instala la última `v1.x.y` estricta y rechaza un tag con prefijo; por eso el tag debe ser `vX.Y.Z` (027 de rigorkit).
- Acciones y SHAs verificados con `git ls-remote` (2026-12-02): `actions/checkout` v6.0.3 = `df4cb1c069e1874edd31b4311f1884172cec0e10`, `actions/setup-node` v6.5.0 = `249970729cb0ef3589644e2896645e5dc5ba9c38` (los mismos que usa rigorkit) y `googleapis/release-please-action` v4.4.1 = `5c625bfb5d1ff62eadeeb3772007f7f66fdcf071` (tag ligero).

## Estructura por capa / módulo
| Capa / módulo | Cambio | RF cubiertos |
|---|---|---|
| `README.md` | Reescrito en inglés: qué es, instalación (rigorkit y código), `check`, generador, desarrollo, contribuir y licencia | RF-1, RF-2, RF-3 |
| `package.json` | Añade `repository`, `homepage` y `bugs`; nada más | RF-7 |
| `.github/workflows/ci.yml` (nuevo) | Build y tests en PR y push a `main` | RF-4 |
| `.github/workflows/release-please.yml`, `release-please-config.json`, `.release-please-manifest.json` (nuevos) | PR de release y tag `vX.Y.Z` | RF-5, RF-6 |
| `src/__tests__/public-ready-readme.test.ts`, `public-ready-workflows.test.ts`, `public-ready-secrets.test.ts` (nuevos) | Pruebas por bloque, leen los archivos del repositorio | todos |

## Modelo de datos
- `release-please-config.json`:
```json
{ "$schema": "https://raw.githubusercontent.com/googleapis/release-please/main/schemas/config.json",
  "packages": { ".": { "release-type": "node", "package-name": "devbooster", "changelog-path": "CHANGELOG.md", "include-component-in-tag": false } } }
```
- `.release-please-manifest.json`: `{ ".": "1.1.0" }` (la versión de `package.json`).
- Workflows: `ci.yml` con `on: pull_request` y `push` a `main`, un job con `permissions: contents: read`, pasos checkout, `corepack enable`, setup-node 24, `yarn install --immutable`, `yarn build`, `yarn test`. `release-please.yml` con `on: push` a `main`, `permissions: contents: write, pull-requests: write`, un paso con la acción y `config-file` y `manifest-file`, sin `token` (usa el de la ejecución).

## Algoritmos
```
tests (leen archivos con node:fs; YAML con el paquete yaml; el árbol con git ls-files)
  readme: secciones por encabezado en orden; palabras clave de check; ausencia de "<repository-url>", de "<...>" y de texto en español; URL real; comandos de rigorkit y de código; sección de contribuir (fix, feat, !, tipos que no suben, el dueño mergea el PR de release)
  workflows: parse de ci.yml y release-please.yml; disparadores; pasos y su orden; permisos; cada `uses:` termina en @<40 hex>; el release no usa secrets.* salvo GITHUB_TOKEN implícito (ninguna referencia a secrets)
  release: config válida (node, sin include-component-in-tag verdadero, changelog), manifiesto = version de package.json
  package: repository, homepage y bugs; version, bin y scripts iguales a los de git show HEAD~ del cambio (la prueba compara con los valores esperados fijos)
  secrets: escáner con patrones sobre los archivos versionados y sobre el historial; sin git (no es un repositorio) devuelve "no corrido", nunca "limpio"
```

## Contratos
- Tag: `vX.Y.Z` estricto, sin prefijo de componente (INV-5).
- El PR de release lo abre release-please en `main`; el dueño lo mergea (RF-5, RF-6).
- El CI no ejecuta lint hasta que se arregle su configuración (fuera de alcance).

## Decisiones
- `release-type: node` y `include-component-in-tag: false` frente al valor por defecto con componente: rigorkit exige `vX.Y.Z` estrictos.
- Token por defecto frente a un token personal (decisión del dueño): sin secretos que mantener; el CI no corre sobre el PR de release, que solo cambia versión y changelog.
- Acciones fijadas por SHA frente a etiquetas (INV-2): una etiqueta móvil puede cambiar el código que corre con permisos de escritura.
- `corepack enable` antes de `yarn install`: el repositorio declara `packageManager: yarn@4.9.2`; el yarn 1 del runner no entiende `--immutable`.
- `node-version: 24`, el mismo que usa el desarrollo y los workflows de rigorkit.
- Los tests viven en `src/__tests__/` por el camino de tests congelados de la constitución y de `jest.config.mjs`, aunque leen archivos de fuera de `src/` (INV-1 solo exige no cambiar código de `src/`).
- README en inglés como excepción al idioma de la constitución (decisión del dueño); sin emojis, para que sirva igual en GitHub Pages.

## Constitución
`specs/constitution.md` (español, 9 principios). No toca capas, imports ni el handshake `supports` (principios 1 a 5). Los tests quedan bajo los caminos congelados. Este cambio no modifica `src/` salvo añadir tests (INV-1).

## Estrategia de pruebas
- B1: tests del README y de `package.json` (RF-1 a RF-3, RF-7).
- B2: tests del workflow de CI (RF-4).
- B3: tests del workflow de release, de la configuración y del manifiesto (RF-5, RF-6).
- B4: tests del escáner de secretos (RF-8) y su ejecución real sobre este repositorio.
- No probable con un script: que GitHub Actions ejecute los workflows y que release-please abra su primer PR. Se comprueba al abrir el PR de esta rama (CI) y tras el merge a `main` (release-please); se registra lo que no se pudo ver.

## Riesgos y transversal
- Un workflow con permisos de escritura mal configurado: permisos mínimos por job y SHA fijados (INV-2, INV-4).
- release-please sube una versión inesperada: el manifiesto parte de 1.1.0 y el dueño ve la versión en el PR antes de mergear.
- Los commits SDD (`feat(007): B1 …`) cuentan cada uno para la versión: varios `feat` en un PR dan una sola subida menor.
- Un secreto en el historial público no se puede retirar de las copias ya hechas: si el escaneo encontrara algo, se avisa al dueño antes de seguir.
