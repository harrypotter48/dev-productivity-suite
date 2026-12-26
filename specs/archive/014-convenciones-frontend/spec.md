# Spec 014 — Convenciones de frontend y versión fijada
> Status: approved · Tier: feature · DoD: critical · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: HU-14 — un proyecto Next o React nuevo nace cumpliendo las convenciones del dueño y se revisa con la misma versión en local y en CI.
Artifacts: spec+plan+tasks

## Context and goal
Las convenciones de frontend se repiten en cada proyecto y los presets `next` y `react` no las comprueban: exigen componentes en `src/components/`. Además, un proyecto no decide con qué versión de DevBooster se revisa, así que local y CI pueden dar resultados distintos. El objetivo es que las convenciones vivan una sola vez en los presets, que lo generado las cumpla y que cada proyecto se revise con la versión que fija.

## Users / actors
- El dueño y su equipo, que crean y mantienen proyectos Next y React.
- Los agentes que escriben código en esos proyectos y lo revisan con `check`.
- El CI de cada proyecto.

## User stories
- H1: Como desarrollador quiero que un proyecto nuevo ya tenga la disposición de carpetas acordada y que `check` la haga cumplir.
- H2: Como desarrollador quiero que mi máquina y el CI revisen el proyecto con la misma versión, aunque haya una más nueva instalada.

## Acceptance
El dueño crea un Next y un React, los dos pasan `check` sin editar nada; al mover un componente fuera de su sitio, `check` falla y dice qué regla. Con una versión más nueva instalada, el proyecto se sigue revisando con la que fija.

## Invariants
- INV-1: DevBooster nunca descarga ni instala una versión de sí mismo.
- INV-2: Solo se ejecutan versiones ya instaladas; nada del contenido de un proyecto indica una ruta o un programa a ejecutar.
- INV-3: No se añaden tipos de regla a `check`; las convenciones son datos de los presets.
- INV-4: El preset y la plantilla `nest` no cambian.
- INV-5: Un proyecto sigue pudiendo rebajar o apagar una regla de un preset con su motivo.

## Functional requirements (EARS)
### Disposición generada (H1)
- RF-1: WHEN se crea un proyecto `next` o `react`, THE SYSTEM SHALL poner la interfaz bajo `src/presentation/`, con cada página en `pages/<X>Page/index.tsx` y cada componente en `<Nombre>/index.tsx` dentro de una carpeta `components/`.
- RF-2: WHEN se crea un proyecto `next` o `react` con checks, THE SYSTEM SHALL generar un proyecto que pasa `check` sin hallazgos de ninguna severidad.

### Reglas de los presets `next` y `react` (H1)
- RF-3: IF hay archivos en `src/components/`, `src/pages/`, `src/hooks/` o `src/stores/`, THEN `check` SHALL bloquear.
- RF-4: IF una carpeta dentro de `src/presentation/pages/` no se llama `<X>Page` o no tiene `index.tsx`, o hay un archivo suelto en `pages/`, THEN `check` SHALL bloquear.
- RF-5: IF una carpeta de componente no está en PascalCase o no tiene `index.tsx`, o hay un archivo `.tsx` suelto en una carpeta `components/`, THEN `check` SHALL bloquear.
- RF-6: IF un archivo de una carpeta `hooks/`, `types/`, `constants/`, `helpers/` o `stores/` de `src/presentation/` no termina en `.hook`, `.type`, `.constant`, `.helper` o `.store` según su carpeta, THEN `check` SHALL bloquear; se admite `index.ts`.
- RF-7: IF un archivo de `src/presentation/` cuyo nombre empieza por `use` seguido de mayúscula no termina en `.hook`, THEN `check` SHALL bloquear.
- RF-8: IF hay una carpeta `entities/` bajo `src/presentation/`, THEN `check` SHALL bloquear.
- RF-9: IF en `next` un `app/**/page.tsx` no importa una página de `src/presentation/pages/`, o importa componentes, hooks, stores o `shared`, THEN `check` SHALL bloquear.

### Versión fijada (H2)
- RF-10: WHEN se crea un proyecto que no queda dentro de un repositorio existente, THE SYSTEM SHALL fijar en su configuración la versión exacta de DevBooster que lo creó.
- RF-16: IF un proyecto con checks se crea dentro de un repositorio existente, THEN THE SYSTEM SHALL no escribir la versión en su configuración y decir la línea que hay que añadir en la configuración de la raíz.
- RF-11: WHEN se ejecuta `check`, `run`, `config`, `explain` o `test-rules` en un proyecto que fija una versión instalada, THE SYSTEM SHALL ejecutar esa versión con los mismos argumentos y devolver su salida y su código de salida.
- RF-12: IF no hay instalada ninguna versión que cumpla la fijada, THEN THE SYSTEM SHALL fallar sin ejecutar el comando, y nombrar la versión y el comando para instalarla.
- RF-13: IF el proyecto no fija versión, THEN THE SYSTEM SHALL usar la versión que se invocó.
- RF-14: WHERE el proyecto declara un rango de versiones, THE SYSTEM SHALL usar la invocada si lo cumple y, si no, la más alta instalada que lo cumpla.
- RF-15: IF el valor de la versión no es una versión ni un rango admitido, THEN THE SYSTEM SHALL fallar y nombrarlo sin ejecutar ninguna otra versión.

## Non-functional requirements
- Elegir la versión añade menos de 200 ms a un comando.
- Los mensajes no muestran variables de entorno.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | plantillas `next` y `react` | se crean | página de inicio en `pages/HomePage/index.tsx` y ningún `src/components/` |
| RF-1.E1 | edge | Jest apagado | se crea | la disposición es la misma, sin tests |
| RF-1.F | n/a — fallos de escritura cubiertos en 013 | | | |
| RF-1.S | n/a — archivos fijos | | | |

### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | `next` y `react` con todo activado | `check` | cero hallazgos |
| RF-2.E1 | edge | las cuatro herramientas apagadas | `check` | cero hallazgos |
| RF-2.F1 | failure | proyecto instalado y compilado | `check` | la salida generada no produce hallazgos |
| RF-2.S | n/a — un preset es solo datos | | | |

### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | `src/components/Card.tsx` | `check` | bloquea y nombra la regla |
| RF-3.E1 | edge | `src/config/`, `src/lib/`, `src/domain/` | `check` | sin hallazgos |
| RF-3.F1 | failure | `src/hooks/a.ts` en `react` | `check` | bloquea |
| RF-3.S | n/a — solo nombres de ruta | | | |

### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | `pages/LoginPage/index.tsx` | `check` | sin hallazgos |
| RF-4.E1 | edge | `pages/LoginPage/components/Form/index.tsx` | `check` | sin hallazgos |
| RF-4.F1 | failure | `pages/Login/index.tsx` o `pages/Login.tsx` | `check` | bloquea |
| RF-4.S | n/a — solo nombres de ruta | | | |

### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | `components/Card/index.tsx` | `check` | sin hallazgos |
| RF-5.E1 | edge | `components/Card/components/Title/index.tsx` | `check` | sin hallazgos |
| RF-5.F1 | failure | `components/Card.tsx` o `components/card/index.tsx` | `check` | bloquea |
| RF-5.S | n/a — solo nombres de ruta | | | |

### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | `hooks/useCard.hook.ts` y `stores/cart.store.ts` | `check` | sin hallazgos |
| RF-6.E1 | edge | `hooks/index.ts` y un test junto al archivo | `check` | sin hallazgos |
| RF-6.F1 | failure | `types/card.ts` | `check` | bloquea |
| RF-6.S | n/a — solo nombres de archivo | | | |

### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | `useCard.hook.tsx` | `check` | sin hallazgos |
| RF-7.E1 | edge | `user.type.ts`, que empieza por `use` pero no es un hook | `check` | sin hallazgos |
| RF-7.F1 | failure | `components/Card/useCard.ts` | `check` | bloquea |
| RF-7.S | n/a — solo nombres de archivo | | | |

### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | `src/domain/entities/user.ts` | `check` | sin hallazgos |
| RF-8.E1 | edge | `presentation/shared/entities/user.ts` | `check` | bloquea |
| RF-8.F1 | failure | `presentation/entities/user.ts` | `check` | bloquea |
| RF-8.S | n/a — solo nombres de ruta | | | |

### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | `app/login/page.tsx` que renderiza `LoginPage` | `check` | sin hallazgos |
| RF-9.E1 | edge | la página importa con alias `@/` o con ruta relativa | `check` | sin hallazgos en las dos |
| RF-9.F1 | failure | `page.tsx` que importa un componente | `check` | bloquea |
| RF-9.S | n/a — un preset es solo datos | | | |

### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | proyecto nuevo | se crea | su configuración fija la versión exacta |
| RF-10.E1 | edge | checks no agregados | se crea | la versión queda fijada igual |
| RF-10.F | n/a — escritura cubierta en 013 | | | |
| RF-10.S | n/a — valor propio de DevBooster | | | |

### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | destino dentro de un repositorio, con checks | se crea | su configuración no tiene `version` y el aviso da la línea `version: X.Y.Z` para la raíz |
| RF-16.E1 | edge | destino dentro de un repositorio, sin checks | se crea | no se escribe la versión y no hay aviso de versión |
| RF-16.F | n/a — escritura cubierta en 013 | | | |
| RF-16.S | n/a — no modifica nada fuera del proyecto | | | |

### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | fija A, instaladas A y una más nueva B, se invoca B | `check` | revisa A |
| RF-11.E1 | edge | se invoca desde una subcarpeta del proyecto | `check` | revisa la fijada |
| RF-11.F1 | failure | la versión fijada devuelve hallazgos | `check` | mismo código de salida y misma salida |
| RF-11.S1 | security | argumentos con espacios, `;` y comillas | `check` | llegan literales, nada se ejecuta |

### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | fija una versión no instalada | `check` | error con la versión y el comando de instalación |
| RF-12.E1 | edge | carpeta de esa versión a medio instalar | `check` | se trata como no instalada |
| RF-12.F1 | failure | fija una versión no instalada | `run test` | no ejecuta la tarea |
| RF-12.S1 | security | no instalada y sin red | `check` | no intenta descargar |

### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | configuración sin versión | `check` | usa la invocada |
| RF-13.E1 | edge | sin configuración de DevBooster | `run test` | el mismo comportamiento de hoy |
| RF-13.F | n/a — errores de configuración ya cubiertos por `check` | | | |
| RF-13.S | n/a — no ejecuta otra versión | | | |

### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | rango que cumple la invocada | `check` | usa la invocada |
| RF-14.E1 | edge | la invocada no cumple y dos instaladas sí | `check` | usa la más alta |
| RF-14.F1 | failure | ninguna instalada cumple | `check` | error de RF-12 |
| RF-14.S | n/a — mismo límite que RF-15 | | | |

### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | `1.2.3`, `^1.2.3`, `~1.2.3`, `>=1.2.3` | `check` | se aceptan |
| RF-15.E1 | edge | `version` declarada en un config de paquete | `check` | el error de hoy, sin cambiar de versión |
| RF-15.F1 | failure | `latest` | `check` | error que lo nombra |
| RF-15.S1 | security | `../../x` como versión | `check` | error, nada se ejecuta |

## Out of scope
- El repo rigorkit: su `rules-check` sigue sin revisar un config que solo tiene `extends` y `run` (diferido).
- Comprobar que `page.tsx` solo compone y que lo usado en 2 o más sitios está en `shared/`: lo mira el revisor.
- Regla de composición para `react`: su punto de entrada de rutas depende de cada proyecto.
- Convenciones de backend, adopción en proyectos existentes, CI de los proyectos y un comando de actualización.
- Versiones anteriores a esta: no eligen la versión fijada y siguen dando el error de versión de hoy.

## Completion criteria
- Todos los escenarios con test en verde y el comprobador de escenarios sin faltantes.
- Un `next` y un `react` recién creados instalan, pasan sus tareas y `check`.
- Los tests de la 013 que fijan `src/components/` o los ids de regla anteriores cambian con un `test(amend)` aprobado por el dueño, sin debilitar lo que comprueban.
- Crítico: prueba de que un proyecto no puede hacer ejecutar nada que no sea una versión instalada.

## Questions and answers
1. ¿Las convenciones se copian en cada proyecto? → No, son globales: se generan y se comprueban desde un solo sitio.
2. ¿Dónde va la interfaz? → `src/presentation/`, sin `entities`.
3. ¿Cómo es un componente? → `Card/index.tsx`.
4. ¿Qué hace `page.tsx`? → `export default` y solo renderiza `presentation/pages/<X>Page/index.tsx`.
5. ¿Se fija la versión? → Sí: CI usa la misma que local.
6. ¿Quién la elige al ejecutar? → Cada proyecto, aunque haya una más nueva instalada.
7. ¿Entra rigorkit? → No, solo DevBooster.
8. ¿Lo que no es mecánico? → Cubierto en parte por reglas y el resto por el revisor.
9. ¿Y un proyecto creado dentro de un repo existente, donde `version` solo vale en la raíz? → No se fija y se avisa con la línea para la raíz.

## Open questions
None.

## Approval
2026-12-25: el dueño aprueba la spec, incluidas las cuatro elecciones de la ronda 1, al fijar el objetivo de implementación. Autoriza commits locales por bloque (incluidos `test(red)`), `test(amend)` solo en los tests que fijan `src/components` o los ids de regla anteriores sin debilitarlos, `yarn lint`, `yarn build` e instalar los proyectos generados en una carpeta temporal. No autoriza push, merge, PR, publicar, tocar rigorkit ni instalar versiones de DevBooster en su máquina.

## Clarification — 014, round 1 (2026-12-25) · Verdict: ready for plan
Autoauditoría, sin revisor independiente. Corregido en la ronda: RF-7 contradecía su caso borde. No quedan hallazgos altos ni medios. Cuatro elecciones que no salen de una respuesta del dueño y que la aprobación confirma:
- RF-3 prohíbe también `src/pages/`, `src/hooks/` y `src/stores/`, no solo `src/components/`.
- RF-9 bloquea una ruta que solo redirige; el proyecto la exime con motivo (INV-5).
- RF-10 fija la versión aunque no se agreguen los checks.
- RF-11 elige versión en `check`, `run`, `config`, `explain` y `test-rules`; `create`, `brain`, `code` y `git` usan la invocada.

## Clarification — 014, round 2 (2026-12-25) · Verdict: ready for plan
Enmienda pedida por el diseño: RF-10 chocaba con RF-15.E1 para un proyecto creado dentro de un repositorio existente. El dueño eligió «No fijar y avisar»; RF-10 se acota y se añade RF-16. El aviso solo sale con checks: sin checks no hay nada que revisar y un test de la 013 (RF-21.E1) exige que ese caso no tenga avisos. No quedan hallazgos altos ni medios.
