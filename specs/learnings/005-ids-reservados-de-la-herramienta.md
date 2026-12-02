---
type: learning
status: current
tags: [calidad, enforcement]
source: "specs/archive/005-check-adoption/"
updated: 2026-11-30
---
# Los identificadores que genera la propia herramienta deben estar reservados

> Si un hallazgo interno comparte espacio de nombres con las reglas del usuario, un `ignore` o una rebaja escritos sobre una regla con ese mismo id pueden ocultar los errores de la herramienta.

## Symptom
Un archivo con sintaxis inválida deja de producir error y la ejecución termina en verde, porque una regla del usuario con el id de los errores internos tiene un `ignore` que lo cubre.

## Cause
Los hallazgos se agrupan por id de regla y los ids internos no están separados de los del usuario.

## Solution
Reservar los ids internos y rechazar un config que los use (error de configuración), y no emitir avisos del tipo "lista para endurecer" cuando la ejecución tuvo errores de análisis.

## How to detect it
Declarar una regla con cada id interno y un `ignore` amplio, y comprobar que se rechaza.
