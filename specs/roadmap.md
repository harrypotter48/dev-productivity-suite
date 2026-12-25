# Roadmap — <project>
Flat owner-ordered index: one HU/story/ticket per useful vertical slice, never a layer or CRUD step. Change details live in specs/changes/ (spec Origin carries HU-N); archived changes live in specs/archive/. The Change cell stores the stable change ID.

## Status values
- proposed: not selected yet.
- next: owner-selected next; at most one.
- wip: in progress; at most one.
- done: accepted change archived, keep its entry.

## Stories
| ID | Title | Why (value) | Feature | Size | Depends on | Status | Change |
|---|---|---|---|---|---|---|---|
| HU-1 | `devbooster check` de punta a punta (config `.devbooster/config.yaml`, `file-naming`, texto/JSON, exit 0/1/2, `supports check`) | Primer chequeo mecánico sin LLM, consumible por rigorkit y qagate | check | L | — | done | 001-devbooster-check-core |
| HU-2 | Reglas de estructura: `folder-structure` e `import-boundaries`, con `message`/`hint`/`adr` opcionales en todas las reglas | Cubre estructura de carpetas y capas del agente de arquitectura | check | L | HU-1 | done | 002-check-structure-rules |
| HU-3 | Adopción en proyectos existentes: rebaja con `reason`, `ignore` con motivo, aviso de `warn` listas, `--changed` y `--base` | Adoptar sin bloquear por deuda vieja y sin silencios | check | L | HU-1 | done | 005-check-adoption |
| HU-4 | Monorepo y presets: config por paquete, `extends`, `devbooster config`, `list rules`, `explain`, `test-rules` | Un preset por tipo de proyecto; reglas descubribles y verificables | check | L | HU-1, HU-3 | done | 006-check-presets |
| HU-5 | Reglas integradas `workspace-deps` y la división de `env-manifest` (portadas de qagate, con paridad de tests) | Permite migrar esos plugins de Scan de qagate | check | L | HU-2 | done | 004-check-integrated-rules |
| HU-6 | Reglas de código: `forbidden-code` y `required-code` | Cubre directivas, `export *`, `default`, llamadas y miembros prohibidos o exigidos | check | L | HU-2 | done | 003-check-code-rules |
| HU-7 | DevBooster listo para ser público | README en inglés con `check` y la instalación, CI de build y tests, y versión y tag automáticos con release-please a partir de commits semánticos | release | M | HU-1 a HU-6 | done | 007-public-ready |
| HU-8 | Deuda técnica de DevBooster y de `check` | ESLint arreglado y en el CI, acciones muertas de commander (HW-01), decisiones menores de 006, etiqueta de capa de `config` y borrados en `check --base` | fix | M | HU-7 | done | 008-check-debt |
| HU-9 | Regla `cdk-template` | Una regla de `check` que sintetiza la app CDK y bloquea comodines y administradores de IAM y stacks al borde del límite de recursos, con preset `devbooster:cdk` y sin estado anterior (fase 1) | check | M | HU-8 | proposed | 009-cdk-template |
| HU-10 | Ejecutar `devbooster run test` | Dar a Rigorkit una salida breve de pruebas con el código real y el log completo | run | M | — | done | 010-run-test |
| HU-11 | Ejecutar `devbooster run build\|lint\|typecheck` | Dar a Rigorkit el mismo contrato para compilación, lint y tipos | run | M | HU-10 | done | 011-run-basic-tasks |
| HU-12 | `devbooster brain search` y `read` | Encontrar y leer la nota del vault con menos tokens, tiempo y llamadas | brain | M | — | done | 012-brain |
| HU-13 | Crear proyectos Next, React y Nest que funcionen | Empezar un proyecto con ESLint, Prettier, Jest y typecheck sin configurarlo a mano | create | L | — | wip | 013-plantillas-minimas |
| HU-14 | Un proyecto Next o React nuevo nace cumpliendo las convenciones del dueño y se revisa con la misma versión en local y en CI | No repetir las reglas en cada proyecto ni tener resultados distintos entre máquina y CI | create, check | L | HU-13 | next | — |

## Open questions
- HU-2 puede partirse en triage: `forbidden-code` necesita `typescript` en runtime (hoy solo devDependencies).
- Fuera del roadmap, ya diferido: presets locked/publicados y plugins de código (BP-39), integración en qagate (BP-41), `init`/`list` ocultos (BP-42).

## Entrevista del dueño para HU-2, HU-5 y HU-6 (2026-11-30, respuestas que alimentan las specs)
- Analizador: `typescript` como dependencia de runtime (mismo AST que los plugins de qagate); entra con la primera regla que lee código (import-boundaries).
- Corte: HU-2 estructura (`folder-structure`, `import-boundaries`) y HU-6 código (`forbidden-code`, `required-code`); HU-5 reglas integradas aparte.
- Lenguajes de las reglas de código: ts, tsx, js, jsx, mjs, cjs.
- `import-boundaries`: zonas con lista de prohibidos (`from` no puede importar `to`).
- `folder-structure`: solo contenido obligatorio (carpetas que coinciden con un patrón deben contener ciertos archivos o subcarpetas).
- `forbidden-code`: llamada y `new`, miembro, directiva, `export *` y `export default`.
- `required-code`: directiva, export con nombre, import de un módulo y llamada a una función.
- Mensajes: `message`, `hint` y `adr` opcionales en cada regla, también en `file-naming`.
- Reglas integradas: se declaran como cualquier regla en `rules`, con las mismas claves del plugin de qagate (`packageGroups`, `internalPrefixes`, `sourceDirs`, `excludeDirs`).
- `env-manifest` se divide en reglas separadas, cada una con su severidad (la división exacta se define en la spec de HU-5).
- Hallazgos sin línea: `line` 1. Paridad con qagate: portar los casos de sus tests como escenarios.

## Entrevista del dueño para HU-14 (2026-12-25, respuestas que alimentan la spec)
Punto de partida para `sdd-triage`. ID, tier y spec sin aprobar.

Decidido por el dueño:
- Las convenciones son globales y no se copian en cada proyecto: DevBooster genera con ellas y rigorkit las comprueba.
- Frontend bajo `src/presentation/`, sin `entities` (van en `domain`).
- En Next, `app/<ruta>/page.tsx` con `export default` solo renderiza `src/presentation/pages/<X>Page/index.tsx`.
- Componentes en `<Componente>/index.tsx`.
- Todos usan la última versión, pero hace falta fijarla para que CI use la misma que la máquina local.
- El lanzador ejecuta la versión que fija cada proyecto.

Propuesto y no objetado (confirmar en la spec):
- Las convenciones viven en los presets de DevBooster, sin repo aparte; el proyecto puede sobrescribirlas en `.devbooster/config.yaml`.
- `src/presentation/components/` para componentes y `shared/` para lo usado en 2 o más sitios.
- Sufijos `.hook`, `.type`, `.constant`, `.helper`, `.store`.
- La versión se fija con `version:` del config raíz; si falta, error con el comando de instalación, sin descarga automática.

Objetivo propuesto (sin aprobar), criterios:
1. Los presets `next` y `react` exigen las convenciones acordadas.
2. Un `next` y un `react` recién generados pasan `devbooster check`, y un ejemplo que incumple cada regla falla.
3. El lanzador ejecuta la versión fijada o da error con el comando de instalación.
4. `rules-check` de rigorkit revisa un config que solo tiene `extends` y `run`.
5. Tests acotados, lint y build en verde en los dos repos.

Fuera de alcance: gestor propio («forja»), convenciones de backend, adopción en synapse, CI de los proyectos, un comando de actualización.

Sin comprobar o sin resolver:
- Que todas las convenciones se puedan expresar con las reglas actuales.
- El lanzador lo escribe el instalador de rigorkit (`lib/devbooster.sh`), así que el criterio 3 toca ese repo.
- No publicar la 2.0.0 hasta que entren HU-13 y HU-14.
