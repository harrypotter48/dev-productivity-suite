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
| HU-2 | Resto de tipos declarativos: `folder-structure`, `import-boundaries`, `forbidden-code`, `required-code` | Cubre casi todo lo que revisa el agente de arquitectura | check | L | HU-1 | proposed | |
| HU-3 | Adopción en proyectos existentes: rebaja con `reason`, `ignore` con motivo, aviso de `warn` listas, `--changed` y `--base` | Adoptar sin bloquear por deuda vieja y sin silencios | check | L | HU-1 | proposed | |
| HU-4 | Monorepo y presets: config por paquete, `extends`, `devbooster config`, `list rules`, `explain`, `test-rules` | Un preset por tipo de proyecto; reglas descubribles y verificables | check | L | HU-1, HU-3 | proposed | |
| HU-5 | Reglas integradas `workspace-deps` y `env-manifest` | Permite migrar esos dos plugins de Scan de qagate | check | L | HU-1 | proposed | |

## Open questions
- HU-2 puede partirse en triage: `forbidden-code` necesita `typescript` en runtime (hoy solo devDependencies).
- Fuera del roadmap, ya diferido: presets locked/publicados y plugins de código (BP-39), integración en qagate (BP-41), `init`/`list` ocultos (BP-42).
