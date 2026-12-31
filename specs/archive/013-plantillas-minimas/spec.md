# Spec 013 — Plantillas mínimas: Next, React y Nest
> Status: approved (dueño, 2026-12-25) · Tier: feature · DoD: critical · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: HU-13 — dejar usable la creación de proyectos con lo que más se usa: Next, React y Nest, con ESLint, Prettier, Jest y typecheck.
Artifacts: spec+plan+tasks

## Context and goal
La creación de proyectos genera carpetas, pero varias opciones se aceptan y no hacen nada, ninguna plantilla trae `.gitignore`, no hay Nest y nada comprueba que un proyecto generado funcione. El objetivo es ofrecer tres plantillas que funcionen recién creadas y ninguna opción sin efecto.

## Users / actors
- El dueño y su equipo, que empiezan un proyecto desde una plantilla, respondiendo preguntas o con un archivo de configuración.
- Los agentes que crean proyectos sin preguntas.

## User stories
- H1: Como desarrollador quiero un proyecto Next, React o Nest que instale, revise, pruebe y compile sin tocarlo.
- H2: Como desarrollador quiero apagar ESLint, Prettier, Jest o typecheck cuando no los quiero.
- H3: Como desarrollador quiero que una opción que no existe me dé un error y no un proyecto incompleto.
- H4: Como desarrollador quiero que un fallo al crear no deje restos ni parezca un éxito.

## Acceptance
El dueño crea un proyecto de cada plantilla y, sin editar ningún archivo, instala con Yarn y pasan las tareas que el proyecto declara. Pedir `deploy` o `ci` no crea nada y explica por qué.

## Invariants
- INV-1: Nunca se escribe en un destino que no sea un directorio inexistente o vacío.
- INV-2: Ninguna opción aceptada queda sin efecto.
- INV-3: Crear un proyecto no instala dependencias ni ejecuta código del proyecto creado.
- INV-4: Las reglas de `check` y el comportamiento de `check`, `run`, `brain`, `code` y `git` no cambian; de los presets solo cambian los de plantilla (RF-19).

## Functional requirements (EARS)
### Plantillas (H1)
- RF-1: THE SYSTEM SHALL ofrecer exactamente las plantillas `next`, `react` y `nest`.
- RF-2: IF se pide `react-next`, `react-vite` o `basic-web`, THEN THE SYSTEM SHALL fallar sin escribir y nombrar la plantilla que la reemplaza (`next`, `react` y `next`).
- RF-3: WHEN se crea un proyecto, THE SYSTEM SHALL generar un proyecto TypeScript estricto en el que la instalación con Yarn y las tareas declaradas (`build` y las activadas entre `lint`, `typecheck`, `test` y comprobación de formato) terminan con éxito sin editar archivos.
- RF-4: THE SYSTEM SHALL incluir en todo proyecto `.gitignore`, un archivo de ejemplo de variables de entorno, la versión de Node requerida y una versión fija de Yarn 4 que instala en `node_modules`.
- RF-5: THE SYSTEM SHALL declarar en la configuración de DevBooster del proyecto las tareas activadas entre `test`, `build`, `lint` y `typecheck`, de modo que `devbooster run` las ejecute.
- RF-6: WHEN se crea un proyecto `nest`, THE SYSTEM SHALL incluir un endpoint de salud que responde que el servicio está disponible.
- RF-7: IF un proyecto `nest` arranca con `PORT` o `NODE_ENV` inválida, THEN el proyecto SHALL detenerse y nombrar la variable sin mostrar su valor; ambas son opcionales y tienen valor por defecto.

### Opciones (H2, H3)
- RF-8: THE SYSTEM SHALL activar ESLint, Prettier, Jest y typecheck cuando no se indique lo contrario.
- RF-9: WHERE una de esas cuatro opciones está desactivada, THE SYSTEM SHALL omitir sus archivos, dependencias, scripts y tareas; con typecheck desactivado solo se omiten su script y su tarea, porque el proyecto sigue siendo TypeScript y `build` puede comprobar tipos.
- RF-10: THE SYSTEM SHALL ofrecer, además de esas cuatro, solo las opciones de agregar los checks de DevBooster (RF-24) e iniciar Git con un primer commit, cuyo mensaje se puede indicar.
- RF-11: IF la configuración pide una opción retirada o desconocida (CI, deploy, Cypress, Vitest, Stylelint) activada, THEN THE SYSTEM SHALL fallar sin escribir y nombrar cada opción rechazada.

### Nombre y destino (H1)
- RF-12: WHEN se indica un destino como argumento, THE SYSTEM SHALL usar el nombre de su carpeta como nombre del proyecto, sin volver a preguntarlo.
- RF-13: WHEN el archivo de configuración declara un nombre distinto del nombre del destino, THE SYSTEM SHALL avisarlo y usar el del destino.
- RF-14: IF el nombre del proyecto no es válido como nombre de paquete (minúsculas, números, `-` y `_`, empezando por letra o número, hasta 214 caracteres), THEN THE SYSTEM SHALL fallar sin escribir.

### Fallos (H4)
- RF-15: IF el destino existe y no es un directorio vacío, THEN THE SYSTEM SHALL fallar sin modificarlo.
- RF-16: IF falla la escritura de cualquier archivo, THEN THE SYSTEM SHALL borrar solo lo que creó y terminar con error.
- RF-20: IF la creación se interrumpe con Ctrl+C o una señal de terminación, THEN THE SYSTEM SHALL borrar solo lo que creó y terminar con error.
- RF-17: IF falla el inicio de Git o el primer commit, THEN THE SYSTEM SHALL conservar el proyecto, terminar con éxito y avisar la causa y los comandos para completarlo.
- RF-21: WHEN el destino está dentro de un repositorio Git existente, THE SYSTEM SHALL crear el proyecto sin iniciar Git ni hacer commit, y avisarlo.
- RF-22: THE SYSTEM SHALL limitar sus operaciones de Git al repositorio del destino, aunque el entorno señale otro repositorio.
- RF-18: WHEN la creación termina, THE SYSTEM SHALL mostrar la versión de Node requerida y los comandos para activar Corepack, instalar con Yarn y arrancar ese proyecto.
- RF-23: THE SYSTEM SHALL entrecomillar cada ruta y mensaje de los comandos que muestra de modo que, al pegarlos, no se ejecute nada de su contenido.

### Presets (H1)
- RF-19: THE SYSTEM SHALL ofrecer los presets `devbooster:next`, `devbooster:react` y `devbooster:nest` en lugar de `devbooster:react-next` y `devbooster:react-vite`, y un proyecto recién creado SHALL pasar `check` con el preset de su plantilla.
- RF-24: WHEN se crea un proyecto respondiendo preguntas, THE SYSTEM SHALL preguntar si se agregan los checks de DevBooster, con sí como respuesta propuesta; un archivo de configuración que no lo indique los agrega.
- RF-25: WHERE los checks están agregados, THE SYSTEM SHALL configurar en el proyecto el preset de su plantilla, y todo el código generado SHALL pasar `check` sin hallazgos de ninguna severidad y sin reglas apagadas, rebajadas ni archivos ignorados para lograrlo.
- RF-26: THE SYSTEM SHALL incluir en cada preset de plantilla reglas de estructura de carpetas, nombres de archivo, límites entre capas, código prohibido o exigido, variables de entorno declaradas y ausencia de secretos en el archivo de ejemplo de variables.
- RF-27: IF se agregan los checks y los archivos generados quedan fuera de Git, THEN THE SYSTEM SHALL avisar que `check` necesita que estén en Git y mostrar los comandos.

## Non-functional requirements
- La verificación de RF-3 cubre, por plantilla: todo activado, las cuatro opciones apagadas y cada una apagada por separado (con checks), más una con los checks sin agregar (21 proyectos), y la corre el CI de DevBooster con una matriz; hasta que corra, queda pendiente.
- Las versiones de las dependencias generadas son compatibles entre sí y con la versión de Node declarada.
- Los archivos generados no contienen secretos.

## Test scenarios
### RF-1
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-1.H1 | happy | una instalación de DevBooster | se listan las plantillas | salen `next`, `react` y `nest` |
| RF-1.E | n/a — lista cerrada | | | |
| RF-1.F1 | failure | plantilla `angular` | se crea | error, nada escrito |
| RF-1.S1 | security | plantilla `../x` | se crea | error, nada leído fuera de las plantillas |

### RF-2
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-2.H1 | happy | `--template react-next` | se crea | error que nombra `next`, nada escrito |
| RF-2.E1 | edge | `react-vite` en el archivo | se crea | error que nombra `react` |
| RF-2.F | n/a — RF-1.F1 | | | |
| RF-2.S | n/a — RF-1.S1 | | | |

### RF-3
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-3.H1 | happy | cada plantilla con todo activado | se instala y se corren las tareas | todas pasan |
| RF-3.E1 | edge | las cuatro opciones apagadas | se instala y compila | pasa |
| RF-3.F1 | failure | un error de tipos o un test roto introducido a mano | se corre la tarea | falla: la tarea comprueba de verdad |
| RF-3.S | n/a — sin entrada no confiable; dependencias cubiertas en plan | | | |

### RF-4
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-4.H1 | happy | un proyecto nuevo | se revisa | están los cuatro elementos |
| RF-4.E1 | edge | proyecto sin Git | se crea | `.gitignore` está igual |
| RF-4.F | n/a — escritura cubierta por RF-16 | | | |
| RF-4.S1 | security | proyecto instalado y compilado, con `.env`, `.env.local` y `.env.production.local` | `git add .` | no entran esos archivos, `node_modules` ni la salida de compilación; sí entra el archivo de ejemplo |

### RF-5
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-5.H1 | happy | todo activado | `devbooster run test` | ejecuta los tests |
| RF-5.E1 | edge | Jest apagado | `devbooster run test` | error de tarea no declarada |
| RF-5.F | n/a — el contrato de fallo es de `run` | | | |
| RF-5.S | n/a — comandos fijos, sin entrada del usuario | | | |

### RF-6
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-6.H1 | happy | proyecto `nest` en marcha | se consulta la salud | responde disponible |
| RF-6.E | n/a — sin parámetros | | | |
| RF-6.F1 | failure | ruta inexistente | se consulta | respuesta de no encontrado |
| RF-6.S1 | security | consulta sin credenciales | se consulta la salud | no expone variables ni versiones |

### RF-7
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-7.H1 | happy | `PORT` y `NODE_ENV` válidas | arranca | queda escuchando |
| RF-7.E1 | edge | proyecto sin `.env` | arranca | usa los valores por defecto |
| RF-7.F1 | failure | `PORT` no numérico o fuera de rango | arranca | se detiene y la nombra |
| RF-7.S1 | security | valor inválido sensible | arranca | el valor no aparece en la salida |

### RF-8
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-8.H1 | happy | preguntas aceptadas por defecto | se crea | las cuatro activadas |
| RF-8.E1 | edge | archivo que no menciona una opción | se crea | queda activada |
| RF-8.F1 | failure | se cancela cualquier pregunta | — | termina sin escribir, no toma la cancelación como "no" |
| RF-8.S | n/a — sin datos sensibles | | | |

### RF-9
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-9.H1 | happy | ESLint apagado | se crea | sin archivo, dependencia, script ni tarea de ESLint |
| RF-9.E1 | edge | Jest apagado | se crea | tampoco quedan tests ni Testing Library |
| RF-9.F1 | failure | valor que no es verdadero o falso | se crea | error, nada escrito |
| RF-9.S | n/a — sin datos sensibles | | | |

### RF-10
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-10.H1 | happy | Git activado | se crea | repositorio con un commit |
| RF-10.E1 | edge | Git apagado | se crea | sin repositorio |
| RF-10.F | n/a — RF-17 | | | |
| RF-10.S1 | security | mensaje de commit con `;` y comillas | se crea | se guarda literal, nada se ejecuta |

### RF-11
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-11.H1 | happy | archivo con deploy `netlify` activado | se crea | error que nombra deploy, nada escrito |
| RF-11.E1 | edge | deploy y CI con `enabled: false` | se crea | se aceptan |
| RF-11.F1 | failure | dos opciones retiradas | se valida | el error nombra las dos |
| RF-11.S1 | security | clave desconocida | se crea | error, nada escrito |

### RF-12
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-12.H1 | happy | destino `apps/tienda` | se crea | nombre `tienda` |
| RF-12.E1 | edge | destino `.` en carpeta vacía `tienda` | se crea | nombre `tienda` |
| RF-12.F1 | failure | ni argumento ni nombre, sin preguntas | se crea | error, nada escrito |
| RF-12.S | n/a — RF-14 | | | |

### RF-13
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-13.H1 | happy | archivo dice `uno`, destino `dos` | se crea | aviso, nombre `dos` |
| RF-13.E1 | edge | ambos iguales | se crea | sin aviso |
| RF-13.F | n/a — nombre inválido en RF-14 | | | |
| RF-13.S | n/a — RF-14 | | | |

### RF-14
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-14.H1 | happy | `mi-app_2` | se crea | se acepta |
| RF-14.E1 | edge | 214 y 215 caracteres | se crea | pasa el primero, falla el segundo |
| RF-14.F1 | failure | `MiApp` o `_app` | se crea | error, nada escrito |
| RF-14.S1 | security | nombre con comillas, `<` o `{{` | se crea | error, no llega a ningún archivo |

### RF-15
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-15.H1 | happy | carpeta vacía | se crea | proyecto creado |
| RF-15.E1 | edge | carpeta con un solo archivo oculto | se crea | error, intacta |
| RF-15.F1 | failure | el destino es un archivo | se crea | error, intacto |
| RF-15.S1 | security | el destino es un enlace simbólico | se crea | error, lo apuntado intacto |

### RF-16
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-16.H1 | happy | falla el tercer archivo, destino inexistente | se crea | error y el destino no existe |
| RF-16.E1 | edge | destino vacío que ya existía | falla la escritura | la carpeta queda vacía |
| RF-16.F1 | failure | el borrado también falla | se crea | error que nombra lo que quedó |
| RF-16.S1 | security | aparece un archivo ajeno durante la creación | falla la escritura | ese archivo no se borra |

### RF-17
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-17.H1 | happy | Git sin identidad | se crea | proyecto completo, aviso y comandos |
| RF-17.E1 | edge | Git no instalado | se crea | lo mismo |
| RF-17.F1 | failure | un hook global rechaza el commit | se crea | lo mismo |
| RF-17.S1 | security | el commit falla con secretos en el entorno | se crea | el aviso no vuelca el entorno ni la configuración de Git |

### RF-18
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-18.H1 | happy | proyecto `nest` | termina | muestra instalar y arrancar con Yarn |
| RF-18.E1 | edge | destino con espacios | termina | el comando para entrar va entre comillas |
| RF-18.F | n/a — sin éxito no hay mensaje | | | |
| RF-18.S | n/a — no muestra datos del entorno | | | |

### RF-19
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-19.H1 | happy | proyecto recién creado de cada plantilla | `check` con su preset | pasa |
| RF-19.E1 | edge | las cuatro opciones apagadas | `check` con su preset | pasa |
| RF-19.F1 | failure | config con `devbooster:react-next` | `check` | error que lista los presets disponibles |
| RF-19.S | n/a — un preset es solo datos | | | |

### RF-20
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-20.H1 | happy | creación a mitad | Ctrl+C | no quedan restos y termina con error |
| RF-20.E1 | edge | destino vacío que ya existía | señal de terminación | la carpeta queda vacía |
| RF-20.F1 | failure | el borrado falla | Ctrl+C | error que nombra lo que quedó |
| RF-20.S1 | security | aparece un archivo ajeno | Ctrl+C | ese archivo no se borra |

### RF-21
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-21.H1 | happy | destino dentro de un repositorio | se crea con Git | sin repositorio anidado ni commit, con aviso |
| RF-21.E1 | edge | igual, con Git apagado | se crea | sin aviso |
| RF-21.F | n/a — sin Git instalado lo cubre RF-17.E1 | | | |
| RF-21.S1 | security | repositorio exterior con cambios preparados | se crea | su índice e historial no cambian |

### RF-22
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-22.H1 | happy | entorno limpio | se crea con Git | el commit queda en el destino |
| RF-22.E1 | edge | `GIT_DIR` apunta a otro repositorio | se crea | el commit queda en el destino |
| RF-22.F | n/a — RF-17 | | | |
| RF-22.S1 | security | `GIT_DIR` y `GIT_WORK_TREE` de un repositorio ajeno | se crea | el repositorio ajeno no cambia |

### RF-23
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-23.H1 | happy | ruta normal | se muestran comandos | funcionan al pegarlos |
| RF-23.E1 | edge | ruta con espacios y `'` | se pegan | entran en esa carpeta |
| RF-23.F | n/a — solo presentación | | | |
| RF-23.S1 | security | carpeta padre o mensaje con `$(…)` o comillas invertidas | se pegan | nada de eso se ejecuta |

### RF-24
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-24.H1 | happy | preguntas aceptadas por defecto | se crea | checks agregados |
| RF-24.E1 | edge | se responde que no | se crea | sin preset ni reglas; las tareas de `run` siguen declaradas |
| RF-24.F1 | failure | se cancela esa pregunta | — | termina sin escribir |
| RF-24.S | n/a — sin datos sensibles | | | |

### RF-25
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-25.H1 | happy | cada plantilla con checks | `check` | cero hallazgos |
| RF-25.E1 | edge | las cuatro herramientas apagadas | `check` | cero hallazgos |
| RF-25.F1 | failure | proyecto instalado y compilado | `check` | la salida generada no produce hallazgos |
| RF-25.S | n/a — un preset es solo datos | | | |

### RF-26
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-26.H1 | happy | un archivo que viola cada familia de reglas | `check` | un hallazgo de la regla correspondiente |
| RF-26.E1 | edge | tests y archivos de configuración generados | `check` | sin falsos positivos |
| RF-26.F1 | failure | import desde una capa prohibida | `check` | falla |
| RF-26.S1 | security | una clave con aspecto real en el archivo de ejemplo de variables | `check` | falla y no muestra el valor |

### RF-27
| ID | Type | Given | When | Then |
|---|---|---|---|---|
| RF-27.H1 | happy | checks agregados y Git apagado | se crea | aviso y comandos |
| RF-27.E1 | edge | destino dentro de un repositorio | se crea | aviso y comandos, sin tocar ese repositorio |
| RF-27.F | n/a — fallo de Git en RF-17 | | | |
| RF-27.S | n/a — el entrecomillado es RF-23 | | | |

## Out of scope
- `add` sobre proyectos existentes, `doctor`, monorepos y `generate`.
- CI, deploy, Docker, base de datos, autenticación y librerías de estado, formularios o datos.
- Detectar claves escritas en el código.
- Tipos de regla nuevos en `check`; `workspace-deps` y `env-delivery` (no hay monorepo ni Docker) y `cdk-template`.
- Migrar proyectos ya generados.

## Completion criteria
- Todos los escenarios con test en verde y el comprobador de escenarios sin faltantes.
- La matriz de 21 proyectos del CI de DevBooster en verde.
- El dueño crea los tres proyectos y corre instalación y tareas.
- El test congelado de presets contra plantillas cambia con un `test(amend)` aprobado por el dueño.
- Crítico: test de destino no vacío antes de tocar el generador; creación real de las tres plantillas y regresión de RF-15 y RF-16.

## Questions and answers
1. ¿Un solo cambio? → Sí, por bloques Next, React y Nest.
2. ¿ESLint, Prettier, Jest y typecheck se pueden desactivar? → Sí; vienen activados.
3. ¿Qué otras opciones quedan? → Solo Git y el `.gitignore`. Se quitan GitHub Actions y todo el despliegue.
4. ¿Qué Yarn? → Yarn 4.
5. ¿Si falla a mitad? → Fallo de archivos: se borra lo creado y es error. Fallo del commit: queda el proyecto con aviso.
6. ¿Qué trae Nest? → Endpoint de salud y variables de entorno validadas, con tests; sin base de datos ni auth.
7. ¿Opción que ya no existe? → Error claro; desactivada se acepta.
8. ¿Argumento y nombre distintos? → Manda el argumento, con aviso.
9. ¿Nombres? → `next`, `react`, `nest`; los viejos dan error con el nuevo.
10. ¿Y la garantía de pasar `check` con el preset? → Se actualizan los presets y se retiran los viejos.
11. ¿Destino dentro de un repositorio Git? → Sin Git, con aviso.
12. ¿Interrupción a mitad? → Se limpia; un `kill -9` queda fuera.
13. ¿Qué variables valida Nest? → `PORT` y `NODE_ENV`, opcionales con valor por defecto.
14. ¿Quién corre las combinaciones? → El CI de DevBooster.
15. ¿Checks de DevBooster? → Se pregunta si agregarlos y el código generado debe cumplirlos todos.
16. ¿Qué reglas traen? → Set completo por stack.
17. ¿Claves escritas en el código? → Fuera de 013; solo se revisa el archivo de ejemplo.

Consecuencia de 10: un proyecto existente con `devbooster:react-next` o `react-vite` dará error al actualizar DevBooster, y `devbooster:react` pasará a exigir la estructura y las reglas nuevas.

Consecuencia de 9: `react` existía como plantilla sin bundler; ahora ese nombre genera React con Vite.

## Open questions
Ninguna.

## Clarification — 013, round 1 (2026-12-25)
Revisión independiente (sdd-reviewer): 1 alto y 8 medios. El alto (presets) y cuatro medios se resolvieron preguntando al dueño (10 a 14); los otros cuatro con lo ya decidido (RF-9, RF-10, RF-22, RF-23, RF-4.S1).
Para el plan: ruta del endpoint de salud; claves del archivo de configuración; commit que se queda esperando; npm no empaqueta archivos `.gitignore`.

## Clarification — 013, round 2 (2026-12-25) · Verdict: ready for plan
Repaso propio (no independiente) de los requisitos editados y sus escenarios: sin hallazgos altos ni medios.

## Clarification — 013, round 3 (2026-12-25) · Verdict: ready for plan
Requisito nuevo del dueño (15 y 16): RF-24 a RF-27. Repaso propio: sin hallazgos altos ni medios. Para el plan: las reglas concretas de cada preset.

## Clarification — 013, round 4 (2026-12-25) · Verdict: ready for plan
RF-26 se limitó al archivo de ejemplo (17, decisión del dueño). Sin hallazgos altos ni medios.

## Delivery evidence
2026-12-25, sin commits, base `a0e3ad8`:
- `yarn test src`: 956 pasan, 5 omitidos (`013-runtime.test.ts`), 4 pendientes (todo); 80 suites pasan y 1 se omite.
- `check-scenarios.mjs --strict`: 108 escenarios citados en tests. Citar no prueba comportamiento.
- Revisión de seguridad: 0 altos, 0 medios, 4 bajos corregidos. Revisión QA: 1 alto y 4 medios corregidos; sin re-revisión.
- `yarn build` del repo: correcto (Node 24.15.0, macOS).
- `DEVBOOSTER_E2E=1` con la variante `all`: `next` 3 pasan y 2 omitidos (solo Nest), `react` 3 pasan y 2 omitidos tras corregir `lint` (`jest.style.cjs`), `nest` 5 pasan.
- Las otras 6 variantes de `next`, `react` y `nest` (18 ejecuciones, en serie, sin cambios de código): todas en verde. Las 21 combinaciones pasaron en local.
- `yarn lint` del repo: 0 errores y 20 avisos (no comparados con la base), tras corregir 12 errores de formato con `yarn lint:fix`. Después, `yarn build` y `yarn test src` en verde.
- Sin ejecutar: la matriz de CI (Linux, Node 22).
- Pendiente: aceptación del dueño.

Cierre, 2026-12-29 (sustituye los dos puntos anteriores):
- Entró en `main` junto con 014 (PR 17, `62d833b`) y se publicó en la 2.0.0 (PR 18).
- CI del PR 17 sobre `4b231da`: `yarn lint`, `yarn build` y `yarn test` en verde (Node 24). Matriz `Templates`: 21 de 21 en verde (run 51893435864).
- DevBooster 2.0.0 instalada (macOS, Node 24.15.0), `next`, `react` y `nest` con la configuración por defecto, en carpeta temporal: `yarn install`, `lint`, `typecheck`, `test`, `build`, `format:check` y `devbooster check` con 0 hallazgos. Lo ejecutó el agente a petición del dueño, no el dueño.
- `check-scenarios.mjs --strict` sobre `main`: 108 escenarios citados en tests.
- Aceptada por el dueño el 2026-12-29.
