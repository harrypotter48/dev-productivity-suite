---
type: learning
status: current
tags: [configuracion, testing]
source: "specs/archive/003-check-code-rules/"
updated: 2026-11-30
---
# Una declaración ambiente de módulo oculta los tipos reales de la librería

> Una `declare module "x"` escrita a mano sustituye los tipos de la librería: lo que no esté en esa declaración deja de existir para el compilador aunque la librería lo ofrezca.

## Symptom
El compilador rechaza una función u opción que existe en la documentación de la librería ("la propiedad no existe en el tipo"), y los tests no compilan en un lugar que parece correcto.

## Cause
La declaración local tiene prioridad sobre los tipos publicados y solo describe un subconjunto.

## Solution
No ampliar la declaración al vuelo: usar un tipo mínimo local para lo que se necesita (una conversión acotada) y dejar anotado el porqué, o retirar la declaración y usar los tipos de la librería.

## How to detect it
Buscar `declare module` en el repositorio antes de depender de una API de una librería que ya tiene tipos.
