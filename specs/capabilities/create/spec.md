# Capability — create (crear proyectos)
Estado tras el cambio 014-convenciones-frontend (archivo: `specs/archive/014-convenciones-frontend/`). Recoge solo lo de 014: el resto de `create project` está en `specs/changes/013-plantillas-minimas/`, sin archivar. Sin publicar a 2026-12-25.

## Functional requirements (EARS)
### Disposición generada
- RF-1: CUANDO se crea un proyecto `next` o `react`, EL SISTEMA DEBERÁ poner la interfaz bajo `src/presentation/`, con cada página en `pages/<X>Page/index.tsx` y cada componente en `<Nombre>/index.tsx` dentro de una carpeta `components/`.
- RF-2: CUANDO se crea un proyecto `next` o `react` con checks, EL SISTEMA DEBERÁ generar un proyecto que pasa `check` sin hallazgos de ninguna severidad.

### Versión fijada
- RF-10: CUANDO se crea un proyecto que no queda dentro de un repositorio existente, EL SISTEMA DEBERÁ fijar en su configuración la versión exacta de DevBooster que lo creó.
- RF-16: SI un proyecto con checks se crea dentro de un repositorio existente, ENTONCES EL SISTEMA DEBERÁ no escribir la versión en su configuración y decir la línea que hay que añadir en la configuración de la raíz.
