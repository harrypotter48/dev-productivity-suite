# Spec 018 — `brain` como plugin
> Status: draft (implementada bajo el objetivo del dueño, 2027-01-02; sin aprobación explícita de este texto) · Tier: feature · DoD: critical (propuesto) · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite, devbooster-plugins
> Origin: none — el dueño pide que `brain` no lo cargue quien no tiene vault
Artifacts: spec+tasks

## Context and goal
`brain` está en el núcleo y llega a todos. Pasa a ser un plugin del monorepo `devbooster-plugins`, con el mismo comportamiento. Es una ruptura de compatibilidad (versión 3.0.0).

## Functional requirements (EARS)
- RF-1: THE SYSTEM SHALL tratar `brain` como cualquier nombre de plugin: no lo reserva ni lo trae en el núcleo.
- RF-2: WHEN se pregunta `supports brain`, THE SYSTEM SHALL responder afirmativamente solo si el plugin `brain` está instalado, activo y es compatible.
- RF-3: WHEN el plugin está instalado, THE SYSTEM SHALL atender `devbooster brain search|read|find` con los requisitos e invariantes de `brain` (013 incluido), la misma salida, códigos y configuración.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | un plugin llamado `brain` | instalar | se instala y responde |
| RF-1.E1 | edge | sin el plugin | `devbooster --help` | `brain` no aparece |
| RF-1.F1 | failure | sin el plugin | `devbooster brain find x` | falla como un comando desconocido |
| RF-1.S1 | security | sin el plugin, en un repositorio que trae un plugin `brain` | `devbooster brain find x` | no se ejecuta nada del repositorio |
### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | plugin instalado | `supports brain` | 0 |
| RF-2.E1 | edge | plugin desactivado | `supports brain` | 1 sin salida |
| RF-2.F1 | failure | sin plugin | `supports brain` | 1 sin salida |
| RF-2.S1 | security | plugin instalado | `supports brain` | no ejecuta su código |
### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | vault sintético | `find` por el plugin instalado | misma salida y código que en 012/013 |
| RF-3.E1 | edge | `DEVBOOSTER_VAULT` en el entorno | `search` | usa ese vault |
| RF-3.F1 | failure | sin vault configurado | `search` | código 2 y las tres formas de configurarlo |
| RF-3.S1 | security | nota en `personal/` | `search` sin `--include-personal` | no aparece |

## Out of scope
- Cambiar el comportamiento de `brain`.
- Publicar el monorepo o versiones.

## Delivery evidence
- 2027-01-02, local: core `yarn test src` 93 suites en verde y 1 omitida (1189 tests), build, lint, trace y congelados en verde; plugin `npm test` 189 tests. Instalado y ejecutado con el `npm` real en un `HOME` temporal; una plantilla generada, también dentro de un monorepo con workspaces.
- Revisión independiente (sdd-reviewer): 2 medios, 3 bajos. Corregidos la ayuda (`brain help <comando>`), la spec del plugin y el test de `read`.
- Límites: `brain -h` y `brain help` sin comando cambian; los errores de `read` salen antes que las notas; respuestas de más de 10 MB fallan.
- Pendiente: aprobación de esta spec y del dueño; al archivar, retirar `specs/capabilities/brain` del núcleo.
