# Plan técnico — 008-check-debt
## Contexto actual
- `yarn lint` falla por dos causas de configuración, verificadas con la API de ESLint sobre `src/main.ts`: (1) `@typescript-eslint/prefer-const` no existe (el `prefer-const` del core ya está en las reglas); (2) el resolver `typescript` de `settings.import/resolver` no está instalado (`eslint-import-resolver-typescript` no figura en `package.json` ni en `node_modules`), así que todas las reglas `import/*` fallan con "typescript with invalid interface loaded as resolver" y no pueden resolver los imports `.js` que apuntan a archivos `.ts`. Además `import/extensions` pone `js: "never"`, lo contrario de lo que exige ESM (el repo es `"type": "module"` y `tsconfig` usa `moduleResolution: node`).
- `.eslintrc.json` ya ignora `**/*.test.ts`; el script de lint es `eslint "src/**/*.{ts,tsx,js,jsx}"`. El CI (`.github/workflows/ci.yml`, 007) corre instalar, build y tests.
- `DevBoosterCLI.ts:43` y `:50` registran `code context` y `git compact` con `.action(() => runContext([]))` y `.action(() => runCompact([]))`; `main.ts:14-15` intercepta ambos antes de commander, así que esas acciones no se alcanzan.
- `GitRepositoryChanges.changedSince` usa `git diff --raw -z --no-renames`: un renombrado ya llega como `D` + `A`. La rama `D` hace `return` y el borrado no entra en el mapa (test congelado RF-14.F1 de la 005, en `GitRepositoryChanges.test.ts:56` y `introduced.test.ts:45`).
- `introduced.ts`: `isChanged` ya cuenta una carpeta como cambiada si alguna clave del mapa empieza por `carpeta/`; basta que el borrado esté en el mapa. `isIntroduced` por línea mira `change.all` o `change.added`.
- `test-rules.ts` (`runRuleTests`) hace `if (rule.off) continue;` sin dejar rastro; `test-rules/test-rules.ts` solo imprime resultados y no tiene `--format`.
- `layers.ts`: cada `Entry` guarda `layer` (el origen de la última capa que tocó la regla). `mergeRaw` ya borra `reason` y `until` cuando la capa superior declara `severity`, así que el par severidad + motivo viaja junto, pero la etiqueta no. `config.ts:78` imprime `rule.layer` y `run-check.ts:187` etiqueta los avisos de rebaja con `effective.layer`.
- Los commits ya son semánticos (`release-please` los lee). `fix:` sube el parche.

## Estructura por capa / módulo
| Capa / módulo | Cambio | RF cubiertos |
|---|---|---|
| `.eslintrc.json`, `package.json` (devDependency `eslint-import-resolver-typescript`), `yarn.lock` | Quita la regla inexistente, `import/extensions` con `js`/`jsx` en `always` y `ts`/`tsx` en `never`, resolver instalado | RF-1, RF-2 |
| `src/**` (varios archivos, commit aparte) | `yarn lint:fix` del dueño: solo formato y orden de imports | RF-3 |
| `.github/workflows/ci.yml` | Paso `yarn lint` entre instalar y build | RF-4 |
| `src/infrastructure/cli/DevBoosterCLI.ts` | Quita las dos `action` y los imports que dejan de usarse; la declaración para `--help` se queda | RF-5, RF-6 |
| `specs/capabilities/check/spec.md`, `specs/baselines/cli.md` | Texto de `extends`, formato de errores; HW-01 resuelto | RF-7 |
| `src/application/queries/test-rules.ts`, `commands/test-rules/test-rules.ts` | `offRulesWithCases` y su aviso en la salida | RF-8 |
| `src/application/queries/layers.ts`, `effective-rules.ts`, `CheckConfig.ts`, `ConfigResolver.ts`, `commands/config/config.ts`, `run-check.ts` | `severityLayer` en la regla; `config` y los avisos `downgrade` etiquetan con ella | RF-9 |
| `src/domain/ports/RepositoryChanges.ts`, `src/infrastructure/git/GitRepositoryChanges.ts` | `FileChange.deleted`; la rama `D` registra la ruta borrada | RF-10, RF-12 |
| `src/application/queries/introduced.ts` | Un borrado no es un archivo con hallazgos propios; sí cuenta para carpeta | RF-11, RF-12, RF-13 |
| Tests: `src/__tests__/check-debt-lint.test.ts` (B1 y CI), `check-debt-cli.test.ts` (B2), tests junto al código (B3, B4) | Un archivo de tests por bloque | todos |

## Modelo de datos
- `FileChange` (puerto): `{ all: boolean; added: Array<[number, number]>; deleted?: boolean }`. Un borrado es `{ all: false, added: [], deleted: true }`; el campo es opcional, así que el resto del código no cambia.
- `MergedRule` y `EffectiveRule`: campo opcional `severityLayer?: string`. Se rellena cuando la regla tiene `severity` o `reason` heredados; la salida JSON de `config` lo incluye solo cuando difiere de `layer`.
- `RuleTestOutcome` no cambia. Nuevo tipo `OffRuleWithCases { rule: string; layer: string; cases: number }`.
- `.eslintrc.json` (cambios): `import/extensions` → `["error", "ignorePackages", { "js": "always", "jsx": "always", "ts": "never", "tsx": "never" }]`; sin `@typescript-eslint/prefer-const`; `settings.import/resolver.typescript` igual (ahora el paquete existe).
- `ci.yml`: paso `yarn lint` con `run: yarn lint`, sin `continue-on-error`.

## Algoritmos
```
Borrados (GitRepositoryChanges.changedSince)
  para cada entrada de `git diff --raw -z --no-renames <base>`:
    si status == D: result.set(ruta, { all: false, added: [], deleted: true }); continuar
    (el resto igual)
  una sola llamada a Git adicional: ninguna (la lista cruda ya trae los D)  -> NFR-2

introduced.ts
  isChanged(f, changes): changes.has(f.file) && !changes.get(f.file).deleted -> true
                         si es de archivo/carpeta: alguna clave bajo f.file/ (borrada o no) -> true
  isIntroduced(f, changes): si es de archivo/carpeta: isChanged
                            si no: change = changes.get(f.file); si !change o change.deleted -> false; resto igual

Capa de la rebaja (layers.ts)
  al fusionar previous + raw: 
    severityLayer = "severity" in raw ? layer.origin : previous.severityLayer ?? previous.layer
  config (texto y JSON) y avisos downgrade: etiqueta = rule.severityLayer ?? rule.layer

test-rules
  offRulesWithCases(scopes) -> [{ rule, layer, cases }] de las reglas off con tests.length > 0
  el comando imprime antes del resumen y, en `--format json`, añade `notices` solo si hay avisos:  aviso: la regla <id> está apagada (off) y tiene <n> caso(s); no se ejecutaron
  el código de salida no mira estos avisos
```

## Contratos
- `check` sin borrados: misma salida y mismo código (INV-1); `test-rules` sigue en 0 y 1 (INV-2).
- `FileChange.deleted` es solo del puerto de cambios; el JSON de `check` no lo expone.
- Convención de commits: B1 `ci:`/`chore:` (el reformateo `style:`), B2 `refactor:`, B3 `fix:` (`test-rules`, capa) y `docs:` (spec), B4 `fix:`. Los dos `fix:` abren el primer PR de release (1.1.1).

## Decisiones
- D1. Instalar `eslint-import-resolver-typescript` (devDependency, la versión 3.x que acepta ESLint 8) frente a apagar `import/no-unresolved`, `import/extensions` y `import/namespace`. Con el resolver, ESLint comprueba de verdad los imports `.js` → `.ts`; sin él, el lint pierde las reglas de imports. Cuesta una dependencia y que el dueño corra `yarn add -D …`/`yarn install` (cambia `yarn.lock`). Necesita tu aprobación en este plan.
- D2. `import/extensions` con `js: always`/`ts: never` frente a quitar la regla: fija el sufijo `.js` que exige ESM y prohíbe escribir `.ts`.
- D3. El `lint:fix` lo corre el dueño y va en un commit `style:` propio; el agente no corre lint ni `lint:fix`. Si queda algún error que `--fix` no arregla, el dueño pega la salida y se corrige en B1.
- D4. Quitar las `action` frente a quitar la intercepción de `main` (decisión del dueño): cambio mínimo y sin riesgo de comportamiento.
- D5. `severityLayer` como campo nuevo, sin cambiar `layer`: la etiqueta de `layer` sigue siendo la de la última capa que tocó la regla (la usan los errores de validación y `layers.test`); solo la rebaja tiene su capa. Evita enmendar `layers.test`.
- D6. `offRulesWithCases` como función aparte, sin cambiar la firma de `runRuleTests`: sus tests congelados de 006 no se tocan.
- D7. `FileChange.deleted` opcional frente a un puerto nuevo o una segunda lista: un solo mapa, sin llamada extra a Git (NFR-2).
- D8. Tests del CI y del lint en `src/__tests__/` (camino de tests congelados) y tests de B2 a B4 junto al código; `describe("008-check-debt")` en todos para el verificador de escenarios.
- D9. RF-2.E1 y RF-2.F1 se prueban con la API de ESLint sobre texto en memoria con la ruta de un archivo real del proyecto (hace falta para `parserOptions.project`); no corre el lint del repo.
- D10. Enmienda esperada: un solo test congelado de la 005 contradice el cambio, `GitRepositoryChanges.test.ts:56` (RF-14.F1: un borrado no está en el resultado); se enmendará con `test(amend)` aprobado por ti (AMEND-008-A). `introduced.test.ts:45` (RF-14.F1) pasa un mapa vacío y sigue valiendo. `layers.test` no debería necesitar enmienda por D5; si algún test congelado falla por otra causa, se enmienda solo con tu aprobación.

## Constitución
`specs/constitution.md` (español; capas dominio, aplicación e infraestructura; el CLI no importa fs desde el dominio). `FileChange` y su puerto viven en dominio; el cálculo con Git, en infraestructura; `introduced.ts` y `test-rules.ts`, en aplicación. Los tests quedan bajo los caminos congelados. El handshake `supports` no cambia.

## Estrategia de pruebas
- B1: `check-debt-lint.test.ts` (RF-1 a RF-4: configuración, API de ESLint y análisis del workflow). RF-3 lo verifican el dueño (`yarn lint` en verde) y la comparación de la suite antes y después.
- B2: `check-debt-cli.test.ts` (RF-5, RF-6): `--help` del programa de commander y análisis del código de `DevBoosterCLI`; los comandos de `main` se prueban ejecutando `dist` solo si el dueño ya corrió el build, si no con las funciones `runContext` y `runCompact` directamente.
- B3: tests de `test-rules` (RF-8), de capas y `config` (RF-9) junto al código; RF-7 con un test que lee la spec de la capability.
- B4: `GitRepositoryChanges.test.ts` con un repo Git temporal (RF-10, RF-11), `introduced.test.ts` (RF-11 a RF-13) y un test de integración con `check --base` (RF-11.H1).
- Al cerrar: suite completa y build del dueño, demo manual con un repo Git temporal (borrar `index.ts` y correr `check --base`), y revisión independiente.
