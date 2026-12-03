# Spec 007 — DevBooster listo para ser público
> Status: approved · Tier: story · DoD: normal · Owner repo: dev-productivity-suite · Affected repos: none
> Origin: HU-7 — el repositorio ya es público: README que explica `check` y la instalación, CI de build y tests, y versión y tag automáticos a partir de commits semánticos.
Artifacts: spec+plan+tasks

## Context and goal
DevBooster pasó a ser público y rigorkit lo instala desde su repositorio (rigorkit 027). Hoy el README describe solo el generador de proyectos, no menciona `check` (la parte que usan rigorkit y qagate) y dice `git clone <repository-url>`; no hay CI, así que nada comprueba un PR; y cada versión se sube y se etiqueta a mano. Este cambio deja el repositorio listo para un lector externo y para el flujo de releases, sin tocar el código de la CLI.

## Users / actors
- Una persona que llega al repositorio por primera vez y quiere entender qué hace y cómo se instala.
- El dueño del repositorio, que quiere que un PR se compruebe solo y que la versión y el tag salgan de los commits.
- rigorkit, que instala la última versión 1.x a partir de los tags `vX.Y.Z`.

## User stories
- H1: Como lector quiero un README en inglés que explique `check`, sus reglas, la configuración, los códigos de salida y cómo instalarlo.
- H2: Como dueño quiero que cada PR y cada push a `main` corran el build y los tests.
- H3: Como dueño quiero que un PR de release proponga la versión y el CHANGELOG a partir de los commits, y que al mergearlo se cree el tag `vX.Y.Z`.
- H4: Como contribuyente quiero saber qué tipo de commit sube la versión.

## Acceptance
El README nuevo está en inglés y describe `check` y la instalación con la URL real; un PR y un push a `main` ejecutan `yarn install --immutable`, `yarn build` y `yarn test`; en `main`, release-please mantiene un PR de release que sube la versión desde la actual (1.1.0) según los commits y, al mergearlo, crea el tag. Ningún archivo versionado ni el historial contiene secretos.

## Invariants
- INV-1: Este cambio no modifica el código de `src/`, `lib/`, `templates/` ni `addons/`.
- INV-2: Los workflows usan permisos mínimos por job y fijan cada acción por el SHA de un commit, no por una etiqueta móvil.
- INV-3: La versión del manifiesto de release-please es la de `package.json`; si difieren, el primer release subiría una versión equivocada.
- INV-4: Ningún workflow usa secretos del repositorio; solo el token que GitHub da a cada ejecución.
- INV-5: El flujo de tags de rigorkit (`vX.Y.Z` estrictos, sin prefijo de componente) no cambia.

## Functional requirements (EARS)
### README
- RF-1: THE SYSTEM SHALL tener un `README.md` en inglés que describa, en este orden, qué es DevBooster, cómo instalarlo, `devbooster check` (el archivo `.devbooster/config.yaml`, los tipos de regla, severidades y `reason`, `extends` y presets, la salida de texto y JSON, `--base`, los códigos de salida 0, 1 y 2), el generador de proyectos, el desarrollo local y la licencia.
- RF-2: THE SYSTEM SHALL mostrar en el README las dos formas de instalar: con rigorkit (`rigorkit install --with-devbooster` y `rigorkit update --with-devbooster`) y desde el código (`git clone https://github.com/harrypotter48/dev-productivity-suite.git`, `yarn install --immutable`, `yarn build`), sin marcadores como `<repository-url>`.
- RF-3: THE SYSTEM SHALL explicar en el README qué tipo de commit sube la versión (`fix` el parche, `feat` la menor, `!` o `BREAKING CHANGE` la mayor; `docs`, `test`, `chore` y `refactor` no).
### CI
- RF-4: WHEN se abre o actualiza un pull request, o se hace push a `main`, THE SYSTEM SHALL ejecutar en GitHub Actions `yarn install --immutable`, `yarn build` y `yarn test` con permisos de solo lectura.
### Release
- RF-5: WHEN se hace push a `main`, THE SYSTEM SHALL ejecutar release-please con el token por defecto del workflow para crear o actualizar el PR de release, que sube la versión de `package.json` y el `CHANGELOG.md` según los commits desde el último tag.
- RF-6: WHEN el PR de release se mergea, THE SYSTEM SHALL crear el tag `vX.Y.Z` (sin prefijo de componente) y la release de GitHub.
- RF-7: THE SYSTEM SHALL declarar en `package.json` los campos `repository`, `homepage` y `bugs` que apuntan al repositorio público.
### Secretos
- RF-8: THE SYSTEM SHALL no contener secretos (claves, tokens, contraseñas, rutas de usuario) en los archivos versionados ni en el historial; antes de cerrar, se escanea y el resultado se registra.

## Non-functional requirements
- NFR-1: El CI termina en menos de 10 minutos en un runner estándar [proposed; medido en la primera ejecución].

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | el README | se lee | contiene, en ese orden, las secciones de qué es, instalación, `check`, generador, desarrollo y licencia |
| RF-1.E1 | edge | la sección de `check` | se lee | nombra `.devbooster/config.yaml`, los tipos de regla, `extends`, `--base`, el formato JSON y los códigos de salida 0, 1 y 2 |
| RF-1.F1 | failure | el README | se busca texto en español de la versión anterior | no queda ninguno |
| RF-1.S | n/a — documentación sin entrada externa | | | |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | el README | se lee la instalación | muestra los comandos de rigorkit y de código fuente |
| RF-2.E1 | edge | el README | se busca la URL | aparece `https://github.com/harrypotter48/dev-productivity-suite` |
| RF-2.F1 | failure | el README | se buscan marcadores | no hay `<repository-url>` ni `<...>` sin completar |
| RF-2.S | n/a — documentación | | | |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | el README | se lee la sección de contribuir | explica `fix`, `feat` y `!` con su efecto en la versión |
| RF-3.E1 | edge | la misma sección | se lee | dice que `docs`, `test`, `chore` y `refactor` no suben la versión |
| RF-3.F1 | failure | la misma sección | se lee | dice que el PR de release lo mergea el dueño |
| RF-3.S | n/a — documentación | | | |
### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | el workflow de CI | se analiza | se activa con `pull_request` y con `push` a `main` |
| RF-4.E1 | edge | los pasos | se leen | incluyen `yarn install --immutable`, `yarn build` y `yarn test`, en ese orden |
| RF-4.F1 | failure | los permisos | se leen | son solo `contents: read` |
| RF-4.S1 | security | cada acción usada | se lee su referencia | es el SHA de un commit de 40 hexadecimales |
### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | el workflow de release | se analiza | se activa con `push` a `main` y usa release-please |
| RF-5.E1 | edge | `release-please-config.json` | se lee | es de tipo `node`, sin prefijo de componente en el tag |
| RF-5.F1 | failure | el manifiesto | se lee | su versión es la de `package.json` |
| RF-5.S1 | security | el workflow | se analiza | no referencia ningún secreto del repositorio y los permisos son `contents: write` y `pull-requests: write` |
### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | la configuración de release-please | se lee | el tag resultante es `vX.Y.Z` |
| RF-6.E1 | edge | la configuración | se lee | el changelog se escribe en `CHANGELOG.md` |
| RF-6.F1 | failure | la configuración | se lee | no hay `include-component-in-tag: true` |
| RF-6.S | n/a — cubierto por INV-5 y RF-5.S1 | | | |
### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | `package.json` | se lee | `repository.url` apunta al repositorio público |
| RF-7.E1 | edge | `package.json` | se lee | `homepage` y `bugs.url` apuntan al mismo repositorio |
| RF-7.F1 | failure | `package.json` | se lee | no cambia ningún otro campo respecto de la versión anterior (versión, bin, scripts) |
| RF-7.S | n/a — metadatos públicos | | | |
### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | los archivos versionados | se escanean con los patrones de claves | no hay coincidencias |
| RF-8.E1 | edge | el historial | se escanea | no hay coincidencias |
| RF-8.F1 | failure | el escaneo | no puede ejecutarse | se registra como no corrido y no se declara limpio |
| RF-8.S1 | security | los archivos versionados | se buscan rutas de usuario (`/Users/`, `/home/`) | no hay ninguna fuera de ejemplos explícitos |

## Out of scope
- Cambios en `src/`, `lib/`, `templates/`, `addons/` o en `check`.
- GitHub Pages: el README en inglés lo prepara, pero el sitio es otra historia.
- Arreglar el ESLint de la base (por eso el CI no corre lint) y la deuda diferida de `check`.
- `devbooster check --rule <id>`.
- Publicar en npm.

## Completion criteria
- Todos los escenarios probados/verdes; el verificador no deja ninguno sin cubrir.
- Escaneo de secretos del historial registrado.
- El CI corre en verde en el PR de esta rama y release-please abre su primer PR de release tras el merge, o su ausencia queda registrada.
- La suite completa (`yarn test`) y `yarn build` pasan.

## Questions and answers
1. ¿Cuánto cambia el README? → Se reescribe completo y en inglés, porque servirá para GitHub Pages (dueño, 2026-12-02).
2. ¿Qué corre el CI? → Build y tests; el lint queda fuera hasta arreglar su configuración (dueño, 2026-12-02).
3. ¿Qué token usa release-please? → El token por defecto; el CI no corre sobre el PR de release (dueño, 2026-12-02).
4. ¿Quién mergea el PR de release? → El dueño, con un clic (dueño, 2026-12-02).
5. ¿Alcance de DevBooster? → Solo el bloque "listo para público"; la deuda diferida y `check --rule` quedan para después. Decisiones menores ya aprobadas para cuando se haga: aclarar en la spec que `extends` se resuelve desde el directorio del config, mantener el formato nuevo de errores y que `test-rules` avise de las reglas `off` con casos (dueño, 2026-12-02).
6. Supuesto del agente, confirmado con la aprobación de la spec (dueño, 2026-12-02, "Aprobada, al plan"): el README en inglés es una excepción al idioma español de la constitución, que sigue valiendo para specs y comentarios; los tests de esta historia viven en `src/__tests__/public-ready.test.ts` por el camino de tests congelados de la constitución; los escaneos de secretos los corre el agente con patrones propios y el dueño puede añadir `gitleaks`.

## Open questions
- Ninguna.

## Delivery evidence
- Base `a45b466` (main, release 1.1.0); test(red) `5641e3a` (27 tests: 22 en rojo, 5 guardas de regresión). Sin enmiendas. Frontera en freeze.md; `check-frozen-tests --base a45b466 --red 5641e3a`: PASS.
- Implementación: B1 `482620c` (README en inglés y campos `repository`, `homepage` y `bugs`), B2 `022c4d9` (`.github/workflows/ci.yml`), B3 `a67fd23` (`release-please.yml`, `release-please-config.json`, `.release-please-manifest.json`). B4 no cambia archivos: el escáner de secretos ya pasaba.
- `npx jest src/__tests__`: 3 suites, 27 tests, 27 pasan. `check-branch-trace --base a45b466`: PASS. `check-scenarios --strict`: 32 escenarios. Acciones fijadas por SHA verificado con `git ls-remote` el 2026-12-02: `actions/checkout` v6.0.3 `df4cb1c0…`, `actions/setup-node` v6.5.0 `24997072…`, `googleapis/release-please-action` v4.4.1 `5c625bfb…`.
- Escaneo de secretos (RF-8): patrones de claves (AWS, GitHub, Slack, claves privadas, asignaciones a `secret`, `token`, `password` y `api_key` con valor largo con dígitos) sobre los 349 archivos versionados y sobre las líneas añadidas de los 143 commits: 0 coincidencias; rutas de usuario (`/Users/…`, `/home/…`) en los archivos versionados: 0. El primer escaneo del historial marcó `const secret = "never-print-this-secret";`, un texto de ejemplo de un test del propio `check`; el patrón se ajustó para exigir un dígito en el valor y no hay otras coincidencias. Es un escaneo por patrones, no sustituye a `gitleaks`.
- Sin ejecutar (los corre el dueño): `yarn build` y `yarn test` completos de este repositorio; la primera ejecución del CI en el PR (incluido el tiempo, NFR-1, y que los tests que crean commits funcionen con la identidad de Git que el workflow configura); el primer PR de release de release-please tras el merge a `main`, y el ajuste del repositorio "Allow GitHub Actions to create and approve pull requests" (Settings → Actions → General) sin el cual release-please no puede abrir su PR.
- Límites conocidos: el CI no corre lint (la configuración de ESLint falla en la base); el PR de release que abre el token por defecto no dispara el CI; los mensajes por defecto de las reglas siguen en español (el README lo dice); GitHub Pages queda para otra historia.
